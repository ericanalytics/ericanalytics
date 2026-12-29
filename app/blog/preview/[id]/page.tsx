import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PostView from '../../../../components/blog/PostView';
import { isAdmin } from '../../../../lib/adminAuth';
import { getPostById } from '../../../../lib/blogData';
import { getBlogSettings } from '../../../../lib/blogSettings';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Preview',
  robots: { index: false, follow: false },
};

// Draft preview: only works while you are logged in to the dashboard
export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const post = await getPostById(id);
  if (!post) notFound();
  const settings = await getBlogSettings();
  return <PostView post={post} related={[]} settings={settings} preview />;
}
