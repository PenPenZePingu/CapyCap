"use client";

import { useSyncExternalStore } from "react";
import { emptyWorkspace, getWorkspace, subscribeWorkspace } from "./workspace";

export function useWorkspace() {
  return useSyncExternalStore(subscribeWorkspace, getWorkspace, () => emptyWorkspace);
}
