import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CappyCap",
    short_name: "CappyCap",
    description: "Ton tableau de bord étudiant.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fff0d8",
    theme_color: "#321b32",
    icons: [
      { src: "/capy/brand/cappycap-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/capy/brand/cappycap-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
