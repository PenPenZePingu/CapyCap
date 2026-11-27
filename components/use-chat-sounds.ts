"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

const soundFiles = {
  sent: "/capy/sounds/message-envoye.wav",
  reply: "/capy/sounds/reponse-cappy.wav",
} as const;

type ChatSound = keyof typeof soundFiles;

const preferenceKey = "cappycap.chat-sounds";
const preferenceChanged = "cappycap:chat-sounds";
let sessionPreference = true;

function soundsEnabled() {
  try {
    return localStorage.getItem(preferenceKey) !== "off";
  } catch {
    return sessionPreference;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener(preferenceChanged, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(preferenceChanged, notify);
    window.removeEventListener("storage", notify);
  };
}

function setSoundsEnabled(enabled: boolean) {
  sessionPreference = enabled;
  try {
    localStorage.setItem(preferenceKey, enabled ? "on" : "off");
  } catch { /* The mute control still applies in this tab. */ }
  window.dispatchEvent(new Event(preferenceChanged));
}

type SoundPlayer = {
  context: AudioContext;
  clips: Partial<Record<ChatSound, Promise<AudioBuffer>>>;
};

function loadClip(player: SoundPlayer, kind: ChatSound) {
  return player.clips[kind] ??= fetch(soundFiles[kind]).then((response) => {
    if (!response.ok) throw new Error("Chat sound unavailable.");
    return response.arrayBuffer();
  }).then((bytes) => player.context.decodeAudioData(bytes)).catch((error: unknown) => {
    delete player.clips[kind];
    throw error;
  });
}

export function useChatSounds() {
  const enabled = useSyncExternalStore(subscribe, soundsEnabled, () => true);
  const player = useRef<SoundPlayer | null>(null);

  useEffect(() => () => {
    void player.current?.context.close().catch(() => undefined);
    player.current = null;
  }, []);

  function play(kind: ChatSound) {
    if (!soundsEnabled() || typeof AudioContext === "undefined") return;
    try {
      const audio = player.current ??= { context: new AudioContext(), clips: {} };
      // The send gesture unlocks audio before the streamed response arrives.
      const ready = audio.context.state === "running" ? Promise.resolve() : audio.context.resume();
      const clip = loadClip(audio, kind);
      if (kind === "sent") void loadClip(audio, "reply").catch(() => undefined);
      void Promise.all([ready, clip]).then(([, buffer]) => {
        if (player.current !== audio || !soundsEnabled() || audio.context.state !== "running") return;
        const source = audio.context.createBufferSource();
        source.buffer = buffer;
        source.connect(audio.context.destination);
        source.start();
      }).catch(() => undefined);
    } catch { /* Audio availability must not interrupt the conversation. */ }
  }

  return { enabled, setEnabled: setSoundsEnabled, play };
}
