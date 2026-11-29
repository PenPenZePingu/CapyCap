"use client";

import { ArrowUpRight, Heart, House, MapPin, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import Image from "next/image";
import type { Listing, ListingPhoto } from "../../lib/housing/contract";
import styles from "./housing.module.css";
import cards from "../career/career.module.css";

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
  return <article className={cards.offer} aria-labelledby={id + "-title"}>
    <div className={cards.deck}>
      <div className={cards.back}><div className={cards.strip}>
        <span>{listing.rooms === undefined ? "Pièces non renseignées" : listing.rooms + (listing.rooms === 1 ? " pièce" : " pièces")}</span>
        <span>{listing.furnished ?? "Mobilier non renseigné"}</span>
        <OriginalLink listing={listing} />
        <button type="button" onClick={showDetails}>Pourquoi cette offre ?</button>
      </div></div>
      <div className={cards.front}>
        <div className={cards.offerArt}>
          {listing.photo ? <Photo key={listing.photo.url} photo={listing.photo} alt="Photo du logement" /> :
            <House size={55} strokeWidth={1.7} aria-hidden="true" />}
          <button type="button" className={cards.heart} aria-pressed={favorite}
            aria-label={favorite ? "Retirer des favoris" : "Ajouter aux favoris"} onClick={onFavorite}>
            <Heart size={20} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        </div>
        <div className={cards.offerCopy}>
          <p className={cards.employer}>{listing.source}</p>
          <h3 id={id + "-title"} title={listing.title}>{position}. {listing.title}</h3>
          <p className={cards.place}><MapPin size={15} aria-hidden="true" />{listing.location}</p>
          <div className={cards.pills}><span>{listing.type ?? "Type à vérifier"}</span>
            {listing.surface !== undefined && <span>{listing.surface} m²</span>}</div>
          <p>{listing.price === undefined ? "Loyer non renseigné" : listing.price.toLocaleString("fr-FR") + " € / mois"}</p>
          <p className={cards.muted}>{quality}</p>
          <button type="button" aria-haspopup="dialog" onClick={showDetails}>Voir les détails</button>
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
