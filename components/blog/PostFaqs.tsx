import type { BlogFaq } from '../../lib/blog';

// <details> elements that share a name form an exclusive accordion: opening one closes the others
export default function PostFaqs({ faqs, heading }: { faqs: BlogFaq[]; heading: string }) {
  return (
    <section aria-label={heading || 'Frequently Asked Questions'} className={heading ? 'mt-14' : 'mt-8'}>
      {heading && (
        <h2 id="post-faqs" className="scroll-mt-[120px] text-2xl sm:text-3xl font-bold text-white leading-snug mb-6">
          {heading}
        </h2>
      )}
      <div className="space-y-3">
        {faqs.map((faq, i) => (
          <details
            key={i}
            name="post-faq"
            open={i === 0}
            className="group rounded-2xl border border-white/[0.08] bg-white/[0.02] open:border-white/[0.16]"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-5 sm:p-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#60ccf1] [&::-webkit-details-marker]:hidden">
              <h3 className="text-base sm:text-lg font-semibold text-white">{faq.question}</h3>
              <span aria-hidden="true" className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border border-white/15 text-lg leading-none text-white transition-transform group-open:rotate-45 motion-reduce:transition-none">
                +
              </span>
            </summary>
            <p className="whitespace-pre-line px-5 sm:px-6 pb-5 sm:pb-6 text-base leading-relaxed text-white/80">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
