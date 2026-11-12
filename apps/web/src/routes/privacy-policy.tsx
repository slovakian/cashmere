import { Link, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy-policy")({
	staticData: { prerender: true },
	head: () => ({
		meta: [
			{ title: "Privacy Policy · WageSav3" },
			{
				name: "description",
				content: "Privacy policy for the WageSav3 browser extension.",
			},
		],
	}),
	component: PrivacyPolicy,
});

const LAST_UPDATED = "April 30, 2025";

function PrivacyPolicy() {
	return (
		<div className="bg-background text-foreground min-h-svh">
			<div className="container mx-auto max-w-2xl px-4 py-16">
				<div className="mb-10">
					<Link
						to="/"
						className="text-muted-foreground hover:text-foreground mb-8 inline-flex items-center gap-1.5 text-sm transition-colors"
					>
						← WageSav3
					</Link>
					<h1 className="mt-6 text-3xl font-bold tracking-tight">
						Privacy Policy
					</h1>
					<p className="text-muted-foreground mt-2 text-sm">
						Last updated: {LAST_UPDATED}
					</p>
				</div>

				<div className="prose prose-sm dark:prose-invert [&_p]:text-muted-foreground [&_ul]:text-muted-foreground max-w-none space-y-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_p]:leading-relaxed [&_ul]:leading-relaxed">
					<section className="space-y-3">
						<h2>Overview</h2>
						<p>
							WageSav3 ("we", "our", or "the extension") is a browser extension
							that converts prices on webpages into equivalent work time based
							on your hourly wage. We are committed to protecting your privacy.
							This policy explains what information the extension accesses and
							how it is handled.
						</p>
					</section>

					<section className="space-y-3">
						<h2>Information We Do Not Collect</h2>
						<p>
							We do not collect, store, transmit, or share any personal data or
							browsing data. Specifically:
						</p>
						<ul className="ml-4 list-disc space-y-1.5">
							<li>
								<strong>Page content:</strong> The extension reads webpage
								content to detect and annotate prices. This processing happens
								entirely in your browser. None of the page content you visit is
								ever sent to our servers or any third party.
							</li>
							<li>
								<strong>Browsing history:</strong> We do not record, track, or
								transmit the URLs or pages you visit.
							</li>
							<li>
								<strong>Personal information:</strong> We do not ask for,
								collect, or store your name, email address, or any other
								personally identifiable information.
							</li>
							<li>
								<strong>Wage settings:</strong> Your wage and currency
								preferences are stored locally in your browser using the
								browser's built-in storage. This data never leaves your device.
							</li>
						</ul>
					</section>

					<section className="space-y-3">
						<h2>How the Extension Works</h2>
						<p>
							When you visit a webpage, the extension reads the page's text
							content to identify prices and convert them to an equivalent in
							work time. This analysis is performed locally within your browser.
							No data is sent externally at any point during this process.
						</p>
					</section>

					<section className="space-y-3">
						<h2>Local Storage</h2>
						<p>
							The extension may store your preferences (such as your hourly wage
							and preferred currency) using your browser's local extension
							storage. This data is stored only on your device and is not
							accessible to us or any third party.
						</p>
					</section>

					<section className="space-y-3">
						<h2>Third-Party Services</h2>
						<p>
							The extension does not integrate with or send data to any
							third-party analytics, advertising, or tracking services.
						</p>
					</section>

					<section className="space-y-3">
						<h2>Changes to This Policy</h2>
						<p>
							If we make material changes to this privacy policy, we will update
							the "last updated" date above and publish the revised policy on
							this page.
						</p>
					</section>

					<section className="space-y-3">
						<h2>Contact</h2>
						<p>
							If you have any questions about this privacy policy, please open
							an issue on our GitHub repository or contact us at{" "}
							<a
								href="mailto:derproka@gmail.com"
								className="text-foreground underline underline-offset-4"
							>
								derproka@gmail.com
							</a>
							.
						</p>
					</section>
				</div>
			</div>
		</div>
	);
}
