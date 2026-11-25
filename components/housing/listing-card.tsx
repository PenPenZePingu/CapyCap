"use client";

import { ArrowUpRight, Heart, House, MapPin, Ruler, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import Image from "next/image";
import type { Listing, ListingPhoto } from "../../lib/housing/contract";
import styles from "./housing.module.css";

const unknown = "Non renseigné";

export function listingFacts(listing: Listing): [string, string][] {
  const euros = (amount?: number) => amount === undefined ? unknown : amount.toLocaleString("fr-FR") + " €";
  return [
    ["Loyer mensuel", euros(listing.price)],
    ["Localisation", listing.location],
    ["Adresse", listing.address ?? unknown],
    ["Surface", listing.surface === undefined ? unknown : listing.surface + " m²"],
    ["Type", listing.type ?? unknown],
    ["Pièces", listing.rooms === undefined ? unknown : String(listing.rooms)],
    ["Chambres", listing.bedrooms === undefined ? unknown : String(listing.bedrooms)],
    ["Mobilier", listing.furnished ?? unknown],
    ["Charges", listing.charges ?? unknown],
    ["Dépôt", euros(listing.deposit)],
    ["Équipements", listing.equipment?.join(", ") || unknown],
    ["Accessibilité", listing.accessibility?.join(", ") || unknown],
    ["Disponibilité", listing.available === undefined ? "Non renseignée" : listing.available ? "Indiquée par la source" : "Indiquée comme indisponible"],
    ["Source", listing.source],
    ["Récupération", new Date(listing.retrieved).toLocaleDateString("fr-FR")],
  ];
}

function Photo({ photo, alt = "" }: { photo?: ListingPhoto; alt?: string }) {
  const [failed, setFailed] = useState(false);
  let safe = false;
  if (photo?.url) {
    try {
      const url = new URL(photo.url);
      safe = url.protocol === "https:" && !url.username && !url.password && !url.port;
    } catch { /* Fall back to the housing illustration. */ }
  }
  return <div className={styles.photo}>
    {photo && safe && !failed ? <Image src={photo.url} fill alt={alt}
      unoptimized sizes="(max-width: 620px) 90vw, (max-width: 1050px) 45vw, 30vw"
      loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      : <div className={styles.illustration}><span aria-hidden="true"><House size={60} strokeWidth={1.6} /></span>
        <small>Illustration</small></div>}
  </div>;
}

function OriginalLink({ listing }: { listing: Listing }) {
  return <a className={styles.originalLink} href={listing.url} target="_blank" rel="noopener noreferrer">
    Voir l’annonce <ArrowUpRight size={15} aria-hidden="true" />
  </a>;
}

export function ListingCard({ listing, position, favorite, compared, quality, explanation, onFavorite, onCompare }: {
  listing: Listing; position: number; favorite: boolean; compared: boolean; quality: string;
  explanation: string; onFavorite: () => void; onCompare: () => void;
}) {
  const id = useId();
  const details = useRef<HTMLDialogElement>(null);
  const showDetails = () => details.current?.showModal();
  return <article className={styles.listing} aria-labelledby={id + "-title"}>
    <div className={styles.deck}>
      <div className={styles.back} data-layer="info">
        <div className={styles.backStrip}>
          <span className={styles.sourceSticker}>{listing.source}</span>
          <span>{listing.rooms === undefined ? "Pièces non renseignées" : listing.rooms + (listing.rooms === 1 ? " pièce" : " pièces")}</span>
          <span>{listing.furnished ?? "Mobilier non renseigné"}</span>
          <button type="button" aria-haspopup="dialog" onClick={showDetails}>Détails</button>
          <OriginalLink listing={listing} />
        </div>
      </div>
      <div className={styles.front} data-layer="photo">
        <div className={styles.photoFrame}>
          <Photo key={listing.photo?.url} photo={listing.photo} alt={listing.photo ? "Photo du logement" : ""} />
          <span className={styles.price}>{listing.price === undefined ? "Prix non renseigné" :
            <>{listing.price.toLocaleString("fr-FR")} €<small>/ mois</small></>}</span>
          <button type="button" className={styles.heart} aria-pressed={favorite}
            aria-label={favorite ? "Retirer des favoris" : "Ajouter aux favoris"} onClick={onFavorite}>
            <Heart size={21} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.frontCopy}>
          <h3 id={id + "-title"} title={listing.title}>{position}. {listing.title}</h3>
          <div className={styles.metadata}>
            <span><MapPin size={14} aria-hidden="true" />{listing.city && (listing.neighborhood || listing.district)
              ? [listing.city, listing.neighborhood ?? listing.district].join(" · ") : listing.location}</span>
            <span><Ruler size={14} aria-hidden="true" />{listing.surface === undefined ? "Surface non renseignée" : listing.surface + " m²"}</span>
            {listing.type && <span>{listing.type}</span>}
          </div>
          <button type="button" className={styles.detailsButton} aria-haspopup="dialog" onClick={showDetails}>Voir les détails</button>
        </div>
      </div>
    </div>
    <dialog className={styles.listingDialog} ref={details} aria-labelledby={id + "-detail"}>
      <div className={styles.dialogHeading}>
        <span className={styles.sourceSticker}>{listing.source}</span>
        <form method="dialog"><button type="submit" autoFocus aria-label="Fermer les détails"><X size={21} aria-hidden="true" /></button></form>
      </div>
      <h3 id={id + "-detail"}>{listing.title}</h3>
      {listing.photos && listing.photos.length > 1 && <details><summary>Photos du logement ({listing.photos.length})</summary>
        <div className={styles.propertyPhotos}>{listing.photos.map((photo, index) =>
          <Photo key={photo.url} photo={photo} alt={"Photo " + (index + 1) + " du logement"} />)}</div>
      </details>}
      <dl>{listingFacts(listing).map(([name, value]) => <div key={name} className={styles.fact}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <details><summary>Pourquoi cette offre ?</summary><p>{explanation}</p></details>
      <p className={styles.quality}>{quality}</p>
      <div className={styles.row}>
        <OriginalLink listing={listing} />
        <button type="button" aria-pressed={favorite} onClick={onFavorite}>{favorite ? "Retirer des favoris" : "Ajouter aux favoris"}</button>
        <button type="button" aria-pressed={compared} onClick={onCompare}>{compared ? "Retirer du comparatif" : "Comparer"}</button>
      </div>
    </dialog>
  </article>;
}
