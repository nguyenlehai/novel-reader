import type { LegalDoc } from '~/lib/legal-content'

export function LegalPage({ doc }: { doc: LegalDoc }) {
    return (
        <article className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10">
            <h1 className="font-serif text-3xl font-bold">{doc.title}</h1>
            {doc.sections.map(section => (
                <section key={section.heading} className="flex flex-col gap-2">
                    <h2 className="text-lg font-semibold">{section.heading}</h2>
                    <p className="leading-relaxed text-muted">{section.body}</p>
                </section>
            ))}
        </article>
    )
}
