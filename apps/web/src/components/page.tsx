import * as React from "react";

type PageHeaderContextValue = {
	header: React.ReactNode | null;
	setHeader: (node: React.ReactNode | null) => void;
};

const PageHeaderContext = React.createContext<PageHeaderContextValue | null>(null);

export function PageHeaderProvider({ children }: { children: React.ReactNode }) {
	const [header, setHeader] = React.useState<React.ReactNode | null>(null);
	const value = React.useMemo(() => ({ header, setHeader }), [header]);
	return <PageHeaderContext.Provider value={value}>{children}</PageHeaderContext.Provider>;
}

export function PageHeaderOutlet({ fallback }: { fallback?: React.ReactNode }) {
	const ctx = React.useContext(PageHeaderContext);
	const node = ctx?.header ?? null;
	return <>{node ?? fallback ?? null}</>;
}

function Page({ children }: { children: React.ReactNode }) {
	return <>{children}</>;
}

function PageHeader({ children }: { children: React.ReactNode }) {
	const ctx = React.useContext(PageHeaderContext);
	const setHeader = ctx?.setHeader;

	React.useEffect(() => {
		if (!setHeader) return;
		setHeader(children);
		return () => setHeader(null);
	}, [children, setHeader]);

	return null;
}

function PageContent({ children, className }: { children: React.ReactNode; className?: string }) {
	return <div className={className}>{children}</div>;
}

function PageHeaderItem({
	children,
	className,
}: {
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<div className={`flex h-full items-center px-4 ${className ?? ""}`.trim()}>{children}</div>
	);
}

Page.Header = PageHeader;
Page.HeaderItem = PageHeaderItem;
Page.Content = PageContent;

export { Page };
