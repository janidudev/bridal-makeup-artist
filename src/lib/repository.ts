"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { publicStudioQuery } from "@/features/public/queries";
import { seed } from "./seed";
import type { Workspace } from "./model";
import { api, ApiError, isProduction } from "./http-client";
import {
  publishStudioChanges,
  useStudioMode,
  type StudioTopic,
} from "./query-provider";

const DB_NAME = "lumiere-booking-demo-v1";
let state: Workspace | undefined;
let database: Promise<IDBDatabase> | undefined;
let initial: Promise<void> | undefined;
let channel: BroadcastChannel | undefined;
let loadError: string | undefined;
const listeners = new Set<() => void>();
function emit() {
  for (const listener of listeners) listener();
}
function connect() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME, 1);
      open.onupgradeneeded = () => open.result.createObjectStore("workspace");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
  return database;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
async function localCommit<T>(
  command: (workspace: Workspace) => T,
): Promise<T> {
  const db = await connect();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("workspace", "readwrite");
    const store = tx.objectStore("workspace");
    const request = store.get("main");
    let draft: Workspace;
    let result: T;
    let failure: unknown;
    request.onsuccess = () => {
      try {
        draft = request.result ?? seed();
        result = command(draft);
        store.put(draft, "main");
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => {
      state = draft;
      emit();
      resolve(result);
    };
    tx.onabort = () =>
      reject(
        failure ?? tx.error ?? new Error("The changes could not be saved."),
      );
  });
}
async function refresh() {
  const db = await connect();
  const request = db
    .transaction("workspace")
    .objectStore("workspace")
    .get("main");
  request.onsuccess = () => {
    if (request.result) {
      state = request.result;
      emit();
    }
  };
}
function init() {
  if (!initial)
    initial = localCommit(() => {})
      .then(() => {
        if (typeof BroadcastChannel !== "undefined") {
          channel = new BroadcastChannel(DB_NAME);
          channel.onmessage = () => {
            void refresh();
          };
        }
      })
      .catch((error) => {
        loadError =
          error instanceof Error
            ? error.message
            : "The demo database could not be opened.";
        emit();
      });
  return initial;
}
export async function commit<T>(command: (workspace: Workspace) => T) {
  if (isProduction()) return remoteCommit(command);
  await init();
  const result = await localCommit(command);
  channel?.postMessage("changed");
  return result;
}
const getState = () => state;
const getError = () => loadError;
const empty = () => undefined;

type Scope = "admin" | "public";
type RemoteSnapshot = { workspace: Workspace; revision: number };
let remote: RemoteSnapshot | undefined;
let remoteError: string | undefined;
let remoteFetch: Promise<void> | undefined;
let remoteStale = false;
let channelOnline: BroadcastChannel | undefined;
export function markLegacyWorkspaceStale() {
  remoteStale = true;
  onlineChannel()?.postMessage("admin");
}

function refreshRemote() {
  if (!remoteFetch) {
    remoteStale = false;
    remoteFetch = api<RemoteSnapshot>("/api/workspace")
      .then((data) => {
        if (!remote || remote.revision <= data.revision) remote = data;
        remoteError = undefined;
        emit();
      })
      .catch((error) => {
        remoteStale = true;
        remoteError =
          error instanceof Error
            ? error.message
            : "The workspace is unavailable.";
        if (error instanceof ApiError && error.status === 401)
          remote = undefined;
        emit();
      })
      .finally(() => {
        remoteFetch = undefined;
      });
  }
  return remoteFetch;
}
function onlineChannel() {
  if (!channelOnline && typeof BroadcastChannel !== "undefined") {
    channelOnline = new BroadcastChannel("studio-workspace");
    channelOnline.onmessage = (event) => {
      if (event.data === "admin" && remote) void refreshRemote();
    };
  }
  return channelOnline;
}
export function announceEnquiry() {
  onlineChannel()?.postMessage("admin");
  publishStudioChanges(["enquiries", "customers", "notifications"]);
}
async function remoteCommit<T>(command: (workspace: Workspace) => T) {
  if (remoteStale || !remote) await refreshRemote();
  const base = remote;
  if (!base)
    throw new Error(remoteError ?? "The artist workspace is unavailable.");
  const next = structuredClone(base.workspace);
  const result = command(next);
  try {
    const saved = await api<RemoteSnapshot>("/api/workspace", {
      method: "PUT",
      body: JSON.stringify({ revision: base.revision, workspace: next }),
    });
    if (!remote || remote.revision <= saved.revision) remote = saved;
    emit();
    onlineChannel()?.postMessage("admin");
    const resources = [
      "bookings",
      "enquiries",
      "customers",
      "notices",
      "settings",
      "services",
      "website",
      "blocks",
    ] as const;
    publishStudioChanges(
      resources
        .filter(
          (key) =>
            JSON.stringify(base.workspace[key]) !==
            JSON.stringify(saved.workspace[key]),
        )
        .map((key): StudioTopic => (key === "notices" ? "notifications" : key)),
    );
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.status === 409)
      await refreshRemote();
    throw error;
  }
}
export function useWorkspace(scope: Scope = "admin", enabled = true) {
  const mode = useStudioMode();
  const online = mode !== "demo" || (scope === "admin" && isProduction());
  const publicQuery = useQuery({
    ...publicStudioQuery(),
    enabled: online && scope === "public",
  });
  const workspace = useSyncExternalStore(
    subscribe,
    online
      ? () => (scope === "admin" ? remote?.workspace : undefined)
      : getState,
    empty,
  );
  const error = useSyncExternalStore(
    subscribe,
    online ? () => (scope === "admin" ? remoteError : undefined) : getError,
    empty,
  );
  useEffect(() => {
    if (!enabled) return;
    if (!online) {
      void init();
      return;
    }
    if (scope !== "admin") return;
    void refreshRemote();
    onlineChannel();
    const refresh = () => {
      void refreshRemote();
    };
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
    };
  }, [enabled, mode, online, scope]);
  return online && scope === "public"
    ? {
        workspace: publicQuery.data?.workspace,
        error: publicQuery.error?.message,
      }
    : { workspace, error };
}
