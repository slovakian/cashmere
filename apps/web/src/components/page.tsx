import * as React from "react";

function Page({ children }: { children: React.ReactNode }) {
	return <div className="flex min-h-full flex-col">{children}</div>;
}

function PageHeader({ children }: { children: React.ReactNode }) {
	return (
		<div className="border-border flex h-14 min-w-0 shrink-0 items-center border-b">
			{children}
		</div>
	);
}

function PageHeaderItem({
	children,
	className,
}: {
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<div className={`flex h-full items-center px-4 ${className ?? ""}`.trim()}>
			{children}
		</div>
	);
}

function PageContent({
	children,
	className,
}: {
	children: React.ReactNode;
	className?: string;
}) {
	return <div className={className}>{children}</div>;
}

function PageFooter({ children }: { children: React.ReactNode }) {
	return (
		<div className="border-border bg-background sticky bottom-0 z-20 mt-auto flex h-14 min-w-0 shrink-0 items-center border-t">
			{children}
		</div>
	);
}

function PageFooterItem({
	children,
	className,
}: {
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<div className={`flex h-full items-center px-4 ${className ?? ""}`.trim()}>
			{children}
		</div>
	);
}

Page.Header = PageHeader;

Page.HeaderItem = PageHeaderItem;

Page.Content = PageContent;

Page.Footer = PageFooter;

Page.FooterItem = PageFooterItem;

export { Page };
