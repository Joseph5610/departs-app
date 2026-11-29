import type React from 'react';
import { useState } from 'react';
import { useTheme } from 'next-themes';
import { JsonView, darkStyles, defaultStyles } from 'react-json-view-lite';
import 'react-json-view-lite/dist/index.css';
import { Loader2, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ButtonTooltip } from '@/components/ButtonTooltip';
import { CodeBlock, CodeBlockActions, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle } from '@/components/ui/code-block';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import type { AppError } from '@/types';

/** The header's refresh button, spinning while a refetch runs. */
export const RefreshButton = ({ onRefresh, isRefreshing }: { onRefresh: () => void; isRefreshing: boolean }) => (
    <ButtonTooltip label="Refresh">
        <Button variant="secondary" size="icon-xs" onClick={onRefresh} disabled={isRefreshing} aria-label="Refresh">
            <RefreshCw className={isRefreshing ? 'animate-spin' : undefined} />
        </Button>
    </ButtonTooltip>
);

/** A page's loading or failed state; a failure offers to try again. */
export const AdminStatus = ({ error, onRetry }: { error?: AppError | null; onRetry?: () => void }) => error ? (
    <ErrorState error={error} onRetry={onRetry} />
) : (
    <EmptyState icon={Loader2} title="Loading…" className="[&_svg]:animate-spin" />
);

interface JsonBlockProps {
    title: React.ReactNode;
    data: object;
    /** Levels open until the user expands all of them. */
    openDepth: number;
    /** Shown in the header before the expand and copy buttons, such as a count. */
    meta?: React.ReactNode;
    className?: string;
}

/** A JSON tree in a code block, in the app's theme: its title, a toggle opening every level, and a button copying it. */
export const JsonBlock = ({ title, data, openDepth, meta, className }: JsonBlockProps) => {
    const { resolvedTheme } = useTheme();
    const [isExpandedAll, setIsExpandedAll] = useState(false);
    return (
        <CodeBlock className={className}>
            <CodeBlockHeader>
                <CodeBlockTitle>{title}</CodeBlockTitle>
                <CodeBlockActions>
                    {meta}
                    <ButtonTooltip label={isExpandedAll ? 'Collapse all' : 'Expand all'}>
                        <Button variant="ghost" size="icon-xs" onClick={() => setIsExpandedAll(!isExpandedAll)} aria-label={isExpandedAll ? 'Collapse all' : 'Expand all'}>
                            {isExpandedAll ? <Minimize2 /> : <Maximize2 />}
                        </Button>
                    </ButtonTooltip>
                    <CodeBlockCopyButton value={() => JSON.stringify(data, null, 2)} label="Copy JSON" />
                </CodeBlockActions>
            </CodeBlockHeader>
            <div className="min-h-0 flex-1 overflow-auto p-3 pt-1.5 font-mono text-foreground">
                <JsonView
                    key={String(isExpandedAll)}
                    data={data}
                    shouldExpandNode={level => isExpandedAll || level < openDepth}
                    style={{ ...(resolvedTheme === 'light' ? defaultStyles : darkStyles), container: '' }}
                />
            </div>
        </CodeBlock>
    );
};
