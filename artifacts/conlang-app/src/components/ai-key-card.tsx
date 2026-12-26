import { useState } from "react";
import { KeyRound } from "lucide-react";
import { useGetAiStatus } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { providerName, useAiKey, type AiKey } from "@/lib/ai-key";

/** Lets a user plug in their own free API key so AI help runs on their account, not the shared one. */
export function AiKeyCard() {
  const [saved, setSaved] = useAiKey();
  const { data: status } = useGetAiStatus();
  const [provider, setProvider] = useState<AiKey["provider"]>(saved?.provider ?? "mistral");
  const [key, setKey] = useState("");

  const valid = /^[\w.\-]{8,200}$/.test(key.trim());
  const link = provider === "mistral" ? "https://console.mistral.ai/api-keys" : "https://aistudio.google.com/apikey";

  return (
    <Card>
      <CardContent className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{status?.available ? "Your own AI key (optional)" : "Your AI key"}</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {status?.available
                ? `AI help runs on Fiolingo's shared allowance (${providerName(status.provider)}), with a daily limit. If you add your own key, your requests go through your own account instead.`
                : "AI help runs on your own account with an AI provider, so Fiolingo never pays for or shares anyone's usage. Add a key to switch it on."}{" "}
              Your key is kept only in this browser and is sent with your AI requests, never saved on the server. Don't
              use this on a shared computer.
            </p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              You accept the provider's terms yourself. Check them first: free plans often let the provider use your
              requests to improve its models, and Google only allows its paid tier for users in the EEA, UK and
              Switzerland. The reference text and questions you send go to that provider.
            </p>
            {saved ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <p className="text-sm">
                  Using your <span className="font-medium">{providerName(saved.provider)}</span> key (ending …{saved.key.slice(-4)}).
                </p>
                <Button variant="outline" size="sm" onClick={() => setSaved(null)}>Remove key</Button>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="flex gap-2">
                  {(["mistral", "gemini"] as const).map((p) => (
                    <Button key={p} type="button" size="sm" variant={provider === p ? "default" : "outline"} onClick={() => setProvider(p)}>
                      {providerName(p)}
                    </Button>
                  ))}
                </div>
                <Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste your API key" />
                <p className="text-xs text-muted-foreground">
                  Get a free key at{" "}
                  <a href={link} target="_blank" rel="noreferrer" className="text-primary underline">{link.replace("https://", "")}</a>.
                  A key that is rejected shows an error the first time you use AI help.
                </p>
                <Button size="sm" disabled={!valid} onClick={() => { setSaved({ provider, key: key.trim() }); setKey(""); }}>
                  Save key
                </Button>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
