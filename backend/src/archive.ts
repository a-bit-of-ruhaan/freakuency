import { Prisma } from "@prisma/client";
import { Router } from "express";
import { hashValue } from "./crypto.js";
import { allowedArchiveLicenses, audioMimeType, isAllowedArchiveLicense, isPlayableArchiveAudio, selectArchiveAudioFile } from "./archive-license.js";
import { getCached, setCached } from "./cache.js";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { asyncHandler, asyncRouteError } from "./http.js";

const router = Router();
const searchEndpoint = "https://archive.org/advancedsearch.php";
const metadataEndpoint = "https://archive.org/metadata/";

type ArchiveSearchDocument = {
  identifier: string;
  title?: string;
  creator?: string | string[];
  year?: string;
};

type ArchiveSearchResponse = {
  response: {
    docs: ArchiveSearchDocument[];
  };
};

const archiveTrackInclude = {
  mediaAsset: { select: { licenseVerifiedAt: true } },
} satisfies Prisma.TrackInclude;

type StoredArchiveTrack = Prisma.TrackGetPayload<{ include: typeof archiveTrackInclude }>;

let discoveryCache: { expiresAt: number; result: { tracks: Array<Record<string, unknown>> } } | undefined;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isArchiveSearchResponse(value: unknown): value is ArchiveSearchResponse {
  if (!isObject(value) || !isObject(value.response) || !Array.isArray(value.response.docs)) return false;
  return value.response.docs.every((document: unknown) =>
    isObject(document) && "identifier" in document && typeof document.identifier === "string",
  );
}

export function normalizeText(value: string | string[] | undefined, fallback: string): string {
  const text = Array.isArray(value) ? value.join(", ") : value;
  return text?.trim().slice(0, 500) || fallback;
}

export function normalizeGenres(...values: unknown[]): string[] {
  return [...new Set(values.flatMap((value) => {
    const entries = typeof value === "string" ? [value] : Array.isArray(value) ? value : [];
    return entries.flatMap((entry) => typeof entry === "string" ? entry.split(/[;,]/) : []);
  }).map((genre) => genre.trim()).filter((genre) => genre.length > 1 && genre.length <= 40))].slice(0, 8);
}

export function escapeArchiveQuery(value: string): string {
  return value.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, "\\$1");
}

async function archiveJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": config.archiveUserAgent,
      },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    console.error("Internet Archive catalog request failed:", error);
    throw asyncRouteError("Open audio catalog is temporarily unavailable", 502);
  }
  if (!response.ok) {
    console.error(`Internet Archive catalog request failed with status ${response.status}`);
    throw asyncRouteError("Open audio catalog is temporarily unavailable", 502);
  }
  return await response.json() as T;
}

async function getLicensedRecording(document: ArchiveSearchDocument) {
  const identifier = document.identifier;
  if (!/^[a-zA-Z0-9._-]{1,200}$/.test(identifier)) return null;

  const metadataPayload: unknown = await archiveJson<unknown>(
    `${metadataEndpoint}${encodeURIComponent(identifier)}`,
  );
  if (!isObject(metadataPayload) || !isObject(metadataPayload.metadata)) return null;
  const itemMetadata = metadataPayload.metadata;
  const licenseUrl = typeof itemMetadata.licenseurl === "string" ? itemMetadata.licenseurl : undefined;
  if (!isAllowedArchiveLicense(licenseUrl)) return null;
  if (metadataPayload["access-restricted-item"] === true || metadataPayload["access-restricted-item"] === "true") return null;
  const files = Array.isArray(metadataPayload.files)
    ? metadataPayload.files.flatMap((entry: unknown) => {
      if (!isObject(entry) || typeof entry.name !== "string") return [];
      return [{
        name: entry.name,
        size: typeof entry.size === "string" ? entry.size : undefined,
        length: typeof entry.length === "string" ? entry.length : undefined,
        private: typeof entry.private === "string" ? entry.private : undefined,
      }];
    })
    : [];
  const file = selectArchiveAudioFile(files);
  if (!file) return null;

  const metadataTitle = typeof itemMetadata.title === "string" ? itemMetadata.title : undefined;
  const metadataCreator = typeof itemMetadata.creator === "string"
    ? itemMetadata.creator
    : Array.isArray(itemMetadata.creator) && itemMetadata.creator.every((creator): creator is string => typeof creator === "string")
      ? itemMetadata.creator
      : undefined;
  const metadataYear = typeof itemMetadata.year === "string" ? itemMetadata.year : undefined;
  const title = normalizeText(metadataTitle ?? document.title, identifier);
  const creator = normalizeText(metadataCreator ?? document.creator, "Unknown artist");
  const year = metadataYear ?? document.year;
  const metadataAlbum = typeof itemMetadata.album === "string" ? itemMetadata.album : undefined;
  const album = normalizeText(metadataAlbum, typeof year === "string" && year ? `Internet Archive · ${year}` : "Internet Archive");
  const genres = normalizeGenres(itemMetadata.genre)
    .filter((genre) => !["album", "ep", "flac", "mp3", "music", "single"].includes(genre.toLowerCase()));
  const coverUrl = `https://archive.org/services/img/${encodeURIComponent(identifier)}`;
  const durationSeconds = file.length ? Number(file.length) : 0;

  const track = await prisma.track.upsert({
    where: {
      archiveIdentifier_archiveFileName: {
        archiveIdentifier: identifier,
        archiveFileName: file.name,
      },
    },
    create: {
      archiveIdentifier: identifier,
      archiveFileName: file.name,
      audioLicenseUrl: licenseUrl,
      title,
      artist: creator,
      album,
      imageUrl: coverUrl,
      durationMs: Number.isFinite(durationSeconds) ? Math.max(0, Math.round(durationSeconds * 1000)) : 0,
      genres,
    },
    update: {
      title,
      artist: creator,
      album,
      imageUrl: coverUrl,
      durationMs: Number.isFinite(durationSeconds) ? Math.max(0, Math.round(durationSeconds * 1000)) : 0,
      genres,
    },
    include: archiveTrackInclude,
  });

  return track;
}

router.get("/search/archive", asyncHandler(async (request, response) => {
  const query = request.query.q;
  if (typeof query !== "string" || !query.trim()) {
    throw asyncRouteError("Search query is required", 400);
  }

  const escapedQuery = escapeArchiveQuery(query);
  const cacheKey = `archive:search:${hashValue(escapedQuery)}`;
  const cached = await getCached(cacheKey);
  if (cached) {
    response.json(JSON.parse(cached));
    return;
  }

  const url = `${searchEndpoint}?q=${encodeURIComponent(`(title:(${escapedQuery}) OR creator:(${escapedQuery})) AND mediatype:(audio)`)}&fl[]=identifier,title,creator,year&rows=20&output=json`;
  const data = await archiveJson<unknown>(url);

  if (!isArchiveSearchResponse(data)) {
    throw asyncRouteError("Invalid response from Internet Archive", 502);
  }

  const tracks = (await Promise.all(data.response.docs.map((doc) => getLicensedRecording(doc))))
    .filter((track): track is NonNullable<typeof track> => track !== null)
    .map((track) => ({
      ...track,
      isPlayable: isPlayableArchiveAudio(track),
    }));

  const result = { tracks };
  await setCached(cacheKey, JSON.stringify(result), 3600);
  response.json(result);
}));

router.get("/discovery/archive", asyncHandler(async (_request, response) => {
  if (discoveryCache && discoveryCache.expiresAt > Date.now()) {
    response.json(discoveryCache.result);
    return;
  }

  const url = `${searchEndpoint}?q=mediatype:(audio) AND format:(mp3) AND (licenseurl:(*creativecommons.org*))&sort[]=-downloads&fl[]=identifier,title,creator,year&rows=24&output=json`;
  const data = await archiveJson<unknown>(url);

  if (!isArchiveSearchResponse(data)) {
    throw asyncRouteError("Invalid response from Internet Archive", 502);
  }

  const tracks = (await Promise.all(data.response.docs.map((doc) => getLicensedRecording(doc))))
    .filter((track): track is NonNullable<typeof track> => track !== null)
    .map((track) => ({
      ...track,
      isPlayable: isPlayableArchiveAudio(track),
    }));

  const result = { tracks };
  discoveryCache = { expiresAt: Date.now() + 1000 * 60 * 60, result };
  response.json(result);
}));

export default router;