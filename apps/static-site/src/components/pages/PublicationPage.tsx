import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cwd } from "node:process";
import { Slot } from "@/blocks/slot";
import { SlotContext } from "@/blocks/slot-context";
import { getPublicationCollectionSlugs, getRelatedCollectionLinks } from "@/helpers/collection-relationships";
import { loadCollection } from "@/iiif";
import { getValue } from "@iiif/helpers";
import { type Publication, allPublications } from "contentlayer/generated";
import { getTranslations } from "next-intl/server";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";
import { parseDocument } from "yaml";
import { MDXWrapper } from "../MDXWrapper";
import { ArticleFeaturedIIIF } from "../blocks/ArticleFeaturedIIIF";
import { type PublicationEditorFields, PublicationPageEditor } from "../editor/PublicationPageEditor";
import { RelatedLinks } from "../iiif/RelatedLinks";

export interface PublicationPageProps {
  publication: Publication;
  locale: string;
  featured: React.ReactNode;
}

interface PublicationHeading {
  id: string;
  heading: string;
  level: number;
}

export async function PublicationPage(props: PublicationPageProps) {
  const CustomSlot = (inner: any) => {
    return <Slot context={{ publication: props.publication.id, locale: props.locale }} {...inner} />;
  };

  const Small = (props: any) => {
    return <div className="text-lg leading-tight">{props.children}</div>;
  };

  const updateMarkdown = async (markdown: string, fields: PublicationEditorFields) => {
    "use server";
    if (process.env.NODE_ENV !== "development") return;
    const filePath = join(cwd(), "content", props.publication._raw.sourceFilePath);
    const original = await readFile(filePath, "utf8");
    const frontmatter = original.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/)?.[1];
    const metadata = parseDocument(frontmatter ?? "");
    if (metadata.errors.length > 0) throw new Error("Cannot save invalid publication frontmatter");

    for (const [key, value] of Object.entries(fields)) {
      if (Array.isArray(value) ? value.length > 0 : value) {
        metadata.set(key, value);
      } else {
        metadata.delete(key);
      }
    }

    const body = markdown.replace(/^(?:[ \t]*\r?\n)+/, "");
    await writeFile(filePath, `---\n${metadata.toString()}---\n\n${body}`);
    revalidatePath("/[locale]/publications", "page");
    revalidatePath("/[locale]/publications/[publication]", "page");
    revalidatePath("/[locale]/collections/[collection]", "page");
  };

  const [t, relatedCollections, selectedCollections] = await Promise.all([
    getTranslations(),
    getRelatedCollectionLinks(getPublicationCollectionSlugs(allPublications, props.publication.id), props.locale),
    process.env.NODE_ENV === "development"
      ? Promise.all(
          (props.publication.relatedCollections || []).map(async (slug) => {
            const { collection } = await loadCollection(slug);
            return {
              slug,
              title: getValue(collection?.label, { language: props.locale, fallbackLanguages: ["nl", "en"] }) || slug,
            };
          }),
        )
      : [],
  ]);

  const depth = props.publication.depth > 4 ? 4 : props.publication.depth < 1 ? 1 : props.publication.depth;

  const article = (
    <MDXWrapper
      code={props.publication.body.code}
      locale={props.locale}
      context={{
        publication: props.publication.id,
        locale: props.locale,
      }}
    />
  );

  return (
    <div>
      {props.publication.hero ? (
        <div className="h-48 lg:h-96">
          <img src={props.publication.hero} alt="" className="h-full w-full object-cover" />
        </div>
      ) : null}
      <div className="mx-auto grid max-w-xl grid-cols-1 gap-12 lg:max-w-full lg:grid-cols-3">
        <div>
          <div className="sticky top-0 self-start">
            <div className="cut-corners flex flex-col justify-between bg-orange-500 p-5 text-center text-black lg:aspect-square">
              <div className="text-md font-mono uppercase">{t("Article")}</div>
              <div>
                <h1 className="text-xl font-medium leading-snug md:text-4xl">{props.publication.title}</h1>
              </div>
              <div className="font-mono">{props.publication.author}</div>
            </div>
            {process.env.NODE_ENV === "development" ? <div id="frontmatter-editor" /> : null}
            {props.publication.toc ? (
              <div className="cut-corners bg-black p-5 text-white">
                <h3 className="mb-4 text-center font-mono text-sm">{t("Table of contents")}</h3>
                <ul className="pl-4 font-mono">
                  {props.publication.headings
                    .filter((heading: PublicationHeading) => heading.level <= depth)
                    .map((heading: PublicationHeading) => {
                      const leftMargins: {
                        [index: number]: string;
                      } = {
                        1: "ml-0",
                        2: "ml-4",
                        3: "ml-8",
                        4: "ml-12",
                      };
                      return (
                        <li
                          key={heading.id}
                          className={`mb-3 list-disc text-sm underline ${leftMargins[heading.level]}`}
                        >
                          <a href={`#${heading.id}`}>{heading.heading}</a>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ) : null}
            <RelatedLinks heading={t("Related collections")} links={relatedCollections} />
            <Suspense fallback={null}>{props.featured}</Suspense>
          </div>
        </div>
        <div className="h-full lg:col-span-2">
          <article className="prose md:prose-xl max-w-full leading-snug md:leading-normal">
            <SlotContext name="publication" value={props.publication.id}>
              {process.env.NODE_ENV === "development" ? (
                <PublicationPageEditor
                  publication={props.publication}
                  collections={selectedCollections}
                  updateMarkdown={updateMarkdown}
                >
                  {article}
                </PublicationPageEditor>
              ) : (
                article
              )}
            </SlotContext>
          </article>
        </div>
      </div>
    </div>
  );
}
