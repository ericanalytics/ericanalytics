import './blog-prose.css';

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="alternate" type="application/rss+xml" title="Eric Analytics Blog" href="/blog/feed.xml" />
      {children}
    </>
  );
}
