import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Journey from "@/components/Journey";
import { results } from "@/data/quiz";
import { answersFor, isWorld } from "@/lib/share-image";
import { siteName } from "@/lib/site";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ a?: string | string[] }> };

async function read({ params, searchParams }: Props) {
  const { id } = await params;
  const { a } = await searchParams;
  if (!isWorld(id)) notFound();
  const code = typeof a === "string" && answersFor(id, a) ? a : null;
  return { result: results[id], code };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { result, code } = await read(props);
  const title = `${result.worldName} | ${siteName}`;
  // A search result needs more than the one line a link preview shows.
  const search = `${result.quote} ${result.comfort} หนึ่งใน 12 โลกของ${siteName}`;
  const image = { url: `/og/${result.id}${code ? `?a=${code}` : ""}`, width: 1200, height: 630, alt: result.worldName };
  return {
    title,
    description: search,
    alternates: { canonical: `/result/${result.id}` },
    openGraph: { title, description: result.quote, siteName, url: `/result/${result.id}${code ? `?a=${code}` : ""}`, locale: "th_TH", type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description: result.quote, images: [image] }
  };
}

export default async function ResultPage(props: Props) {
  return <Journey shared={await read(props)} />;
}
