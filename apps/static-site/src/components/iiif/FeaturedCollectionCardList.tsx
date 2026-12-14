import type { Collection } from "@iiif/presentation-3";
import type { CSSProperties, ReactNode } from "react";
import { CollectionCard } from "./CollectionCard";
import { FeaturedCollectionCarousel } from "./FeaturedCollectionCarousel";

interface FeaturedCollectionCardListProps {
  background?: string;
  collections?: Collection["items"];
  footer?: ReactNode;
}

export function FeaturedCollectionCardList({ background, collections, footer }: FeaturedCollectionCardListProps) {
  const cards = collections?.filter((item) => item.type === "Collection");
  if (!cards?.length) return null;

  return (
    <div className="mt-8 min-w-0" style={background ? ({ "--card-color": background } as CSSProperties) : undefined}>
      <FeaturedCollectionCarousel footer={footer}>
        {cards.map((collection) => (
          <li key={collection.id} className="min-w-0 snap-start">
            <CollectionCard collection={collection} />
          </li>
        ))}
      </FeaturedCollectionCarousel>
    </div>
  );
}
