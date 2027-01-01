import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronRight, Copy } from "lucide-react";
import pako from "pako";
import { useState } from "react";
import { toast } from "sonner";

interface BlobViewerProps {
    data: any; // Can be base64 string, byte array, or raw string
    label?: string;
}

export function BlobViewer({ data, label }: BlobViewerProps) {
    const [expanded, setExpanded] = useState(false);
    const [content, setContent] = useState<string | null>(null);
    const [isJson, setIsJson] = useState(false);

    const processData = () => {
        if (!data) return "NULL";

        try {
            // 1. Try treating as base64 zlib
            if (typeof data === 'string') {
                // Detect if it looks like base64
                // In D1/SQLite via simple JSON API, BLOBs often come as base64 strings or array of numbers
                // Let's try to assume it's just a string first if it's readable
                if (!data.match(/^[a-zA-Z0-9+/=]+$/)) {
                    // Likely plain text
                    tryJson(data);
                    return data;
                }

                // Try decode base64
                const binString = atob(data);
                const charData = binString.split('').map(x => x.charCodeAt(0));
                const binData = new Uint8Array(charData);

                // Try decompress
                try {
                    const decompressed = pako.inflate(binData, { to: 'string' });
                    tryJson(decompressed);
                    return decompressed;
                } catch (e) {
                    // Maybe not compressed? Just base64 decoded
                    tryJson(binString);
                    return binString;
                }
            }

            // If array of numbers (Cloudflare D1 sometimes returns this for BLOBs)
            if (Array.isArray(data)) {
                const binData = new Uint8Array(data);
                try {
                    const decompressed = pako.inflate(binData, { to: 'string' });
                    tryJson(decompressed);
                    return decompressed;
                } catch {
                    const decoder = new TextDecoder();
                    const str = decoder.decode(binData);
                    tryJson(str);
                    return str;
                }
            }

            // Fallback
            return String(data);
        } catch (e) {
            console.error("Blob decode error", e);
            return `Error decoding: ${e}`;
        }
    };

    const tryJson = (str: string) => {
        try {
            const obj = JSON.parse(str);
            if (obj && typeof obj === 'object') {
                setIsJson(true);
                return JSON.stringify(obj, null, 2);
            }
        } catch {
            setIsJson(false);
        }
        return str;
    };

    const toggle = () => {
        if (!expanded && !content) {
            const processed = processData();
            setContent(typeof processed === 'string' ? processed : JSON.stringify(processed, null, 2));
        }
        setExpanded(!expanded);
    };

    if (!data) return <span className="text-muted-foreground text-xs italic">Empty</span>;

    return (
        <div className="border rounded-md overflow-hidden bg-background">
            <Button
                variant="ghost"
                size="sm"
                onClick={toggle}
                className="w-full justify-start h-8 text-xs font-mono text-muted-foreground hover:text-foreground"
            >
                {expanded ? <ChevronDown className="w-3 h-3 mr-2" /> : <ChevronRight className="w-3 h-3 mr-2" />}
                {label || "Binary Data"}
                <span className="ml-2 opacity-50">
                    ({typeof data === 'string' ? data.length + ' chars' : 'Blob'})
                </span>
            </Button>

            {expanded && (
                <div className="p-2 border-t bg-muted/20 relative group">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="absolute right-2 top-2 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity bg-background border shadow-sm"
                        onClick={() => {
                            navigator.clipboard.writeText(content || "");
                            toast.success("Copied to clipboard");
                        }}
                    >
                        <Copy className="w-3 h-3" />
                    </Button>
                    <pre className={`text-[10px] font-mono overflow-auto max-h-[300px] ${isJson ? 'text-green-600 dark:text-green-400' : 'text-foreground'}`}>
                        {content}
                    </pre>
                </div>
            )}
        </div>
    );
}
