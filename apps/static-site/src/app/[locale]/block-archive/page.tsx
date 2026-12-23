import { setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { BlockArchive } from "../../../blocks/block-archive";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  if (process.env.NODE_ENV === "production") {
    redirect("/");
  }

  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div>
      <BlockArchive />
    </div>
  );
}
