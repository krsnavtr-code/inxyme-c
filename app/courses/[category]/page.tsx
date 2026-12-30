import { redirect } from "next/navigation";

export default async function CourseCategoryRedirectPage({
  params,
}: {
  params: Promise<{ category: string }> | { category: string };
}) {
  const resolvedParams = await params;
  redirect(`/courses?category=${encodeURIComponent(resolvedParams.category)}`);
}
