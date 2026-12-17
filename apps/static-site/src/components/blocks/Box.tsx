import {
  boxCollectionSource,
  boxExhibitionSource,
  boxManifestSource,
  boxPublicationSource,
} from "@/blocks/sources/box-source";
import { Link } from "@/i18n/navigation";
import { block } from "@page-blocks/react";
import { twMerge } from "tailwind-merge";
import { z } from "zod";
import { ThumbnailIcon } from "../ThumbnailIcon";
import { BoxImage } from "./BoxImage";

const boxProps = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  type: z.string(),
  link: z.string(),
  backgroundColor: z
    .enum([
      "bg-orange-500",
      "bg-yellow-400",
      "bg-orange-400",
      "bg-green-500",
      "bg-blue-500",
      "bg-cyan-500",
      "bg-indigo-500",
      "bg-purple-400",
    ])
    .optional(),
  fullHeight: z.boolean().optional(),
  fallbackBackgroundColor: z.string().optional(),
  backgroundImage: z.string().optional(),
  dark: z.boolean().optional(),
  small: z.boolean().optional(),
  unfiltered: z.boolean().optional(),
  className: z.string().optional(),
});

export function BoxView(
  props: z.infer<typeof boxProps> & {
    onImageError?: () => void;
    fallbackType?: string;
    /** Hide the background until it has loaded and decoded, then fade it in. Needs JavaScript to show the image. */
    fadeInImage?: boolean;
    /** A visual copy with no link, hidden from assistive technology and unreachable by focus or pointer. */
    decorative?: boolean;
  },
) {
  const filters = props.unfiltered ? "" : "grayscale";
  const fallbackBackground = props.fallbackBackgroundColor || "bg-yellow-400";
  const backgroundColorBlend = props.backgroundImage ? "mix-blend-multiply" : "";
  const titleSize = props.small ? "md:text-xl" : "text-2xl md:text-4xl";
  const titleClamp = props.small ? "line-clamp-4" : "line-clamp-3";

  const fullHeight = props.fullHeight ? "h-full" : "aspect-square";
  const contentClassName = `z-2 relative p-5 ${
    props.dark ? "text-black" : "text-white"
  }  flex h-full w-full flex-col justify-between gap-3 no-underline`;

  const content = (
    <>
      <div className="text-md text-center font-mono uppercase">{props.type}</div>
      <div
        className={`mx-auto max-w-full overflow-hidden hyphens-auto [hyphenate-limit-chars:12_4_6] [hyphenate-limit-last:always] [overflow-wrap:break-word] [word-break:normal] text-center ${titleSize} ${titleClamp} font-medium`}
      >
        {props.title}
      </div>
      <div className="text-center">{props.subtitle || " "}</div>
    </>
  );

  return (
    <div
      aria-hidden={props.decorative || undefined}
      inert={props.decorative || undefined}
      className={twMerge("cut-corners group relative flex", props.className, fullHeight)}
    >
      <div className={`z-1 absolute inset-0 overflow-hidden ${fallbackBackground}`}>
        {props.backgroundImage && props.fadeInImage ? (
          <BoxImage
            className={`h-full w-full object-cover ${filters} scale-105 [transition:opacity_500ms_ease-out,transform_1000ms_ease-in-out] group-hover:scale-110 motion-reduce:[transition:transform_1000ms_ease-in-out]`}
            src={props.backgroundImage}
            onError={props.onImageError}
          />
        ) : props.backgroundImage ? (
          <img
            alt=""
            className={`h-full w-full object-cover ${filters} scale-105 transition-transform duration-1000 ease-in-out group-hover:scale-110`}
            src={props.backgroundImage}
            onError={props.onImageError}
          />
        ) : null}
        {props.backgroundColor ? (
          <div className={`absolute inset-0 ${backgroundColorBlend} ${props.backgroundColor} pointer-events-none`} />
        ) : null}
        {!props.backgroundImage && props.fallbackType && (
          <ThumbnailIcon
            type={props.fallbackType}
            className="absolute -bottom-[14%] -right-[10%] w-[78%] -rotate-12 text-black/10"
          />
        )}
      </div>
      {props.decorative ? (
        <div className={contentClassName}>{content}</div>
      ) : (
        <Link href={props.link || "/"} className={contentClassName}>
          {content}
        </Link>
      )}
    </div>
  );
}

/**
 * The Box as Page Blocks sees it. Blocks type every prop outside the schema as a render function, so the view-only
 * options (fadeInImage, decorative, fallbackType) are left off here; code that needs them uses BoxView.
 */
export const Box: (
  props: Omit<Parameters<typeof BoxView>[0], "fadeInImage" | "decorative" | "fallbackType">,
) => ReturnType<typeof BoxView> = BoxView;

export const PublicationBox = block(
  {
    label: "Publication box",
    props: boxProps,
    propSources: [boxPublicationSource as any],
    examples: [
      {
        label: "Example publication",
        context: {},
        display: { width: 400 },
        props: {
          backgroundColor: "bg-blue-500",
          backgroundImage:
            "https://dlc.services/thumbs/7/20/76ac865a-099b-43ca-9040-74872c687fff/full/full/0/default.jpg",
          link: "/",
          title: "Example publication name",
          type: "publication",
        },
      },
    ],
  },
  Box.bind(null),
);

export const CollectionBox = block(
  {
    label: "Collection box",
    props: boxProps,
    propSources: [boxCollectionSource as any],
    examples: [
      {
        label: "Example collection",
        context: {},
        display: { width: 400 },
        props: {
          backgroundColor: "bg-purple-400",
          backgroundImage:
            "https://dlc.services/thumbs/7/21/17da5645-e7b1-8870-1de4-ac34fa58420a/full/full/0/default.jpg",
          link: "/",
          title: "Example collection name",
          type: "collection",
        },
      },
    ],
  },
  Box.bind(null),
);

export const ManifestBox = block(
  {
    label: "Manifest box",
    props: boxProps,
    propSources: [boxManifestSource as any],
    examples: [
      {
        label: "Example manifest",
        context: {},
        display: { width: 400 },
        props: {
          backgroundColor: "bg-indigo-500",
          backgroundImage:
            "https://dlc.services/thumbs/7/21/17da5645-e7b1-8870-1de4-ac34fa58420a/full/full/0/default.jpg",
          link: "/",
          title: "Example manifest name",
          type: "object",
        },
      },
    ],
  },
  Box.bind(null),
);

export const ExhibitionBox = block(
  {
    label: "Exhibition box",
    props: boxProps,
    propSources: [boxExhibitionSource as any],
    examples: [
      {
        label: "Example exhibition",
        context: {},
        display: { width: 400 },
        props: {
          backgroundColor: "bg-indigo-500",
          backgroundImage:
            "https://dlc.services/thumbs/7/21/17da5645-e7b1-8870-1de4-ac34fa58420a/full/full/0/default.jpg",
          link: "/",
          title: "Example exhibition name",
          type: "exhibition",
        },
      },
    ],
  },
  Box.bind(null),
);
