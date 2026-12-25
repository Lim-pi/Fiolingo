import { useState } from "react";
import { useAuth } from "@workspace/auth-web";
import { Layout } from "@/components/layout";
import { AiKeyCard } from "@/components/ai-key-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { HIDDEN_KEY, readHidden } from "@/components/special-chars-bar";

export default function SettingsPage() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const [hideChars, setHideChars] = useState(readHidden);

  const setHidden = (hidden: boolean) => {
    setHideChars(hidden);
    try {
      localStorage.setItem(HIDDEN_KEY, hidden ? "1" : "0");
    } catch {
      // The choice just will not be remembered.
    }
  };

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Settings</h1>
          <p className="mt-2 text-muted-foreground">Preferences for how Fiolingo works for you. Some are kept only in this browser.</p>
        </header>

        <Card>
          <CardContent className="p-5 sm:p-6">
            <h2 className="font-semibold">Practice</h2>
            <div className="mt-4 flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="hide-chars" className="text-sm font-medium">Hide the special-letter buttons</Label>
                <p className="mt-1 text-sm text-muted-foreground">Keeps answer screens tidy if you type those letters with your keyboard. You can still show them from the practice screen.</p>
              </div>
              <Switch id="hide-chars" checked={hideChars} onCheckedChange={setHidden} />
            </div>
          </CardContent>
        </Card>

        {isAuthenticated ? (
          <AiKeyCard />
        ) : (
          !isLoading && (
            <Card>
              <CardContent className="flex items-center justify-between gap-4 p-5 sm:p-6">
                <p className="text-sm text-muted-foreground">Sign in to set up AI help.</p>
                <Button onClick={() => login("/settings")}>Sign in</Button>
              </CardContent>
            </Card>
          )
        )}
      </div>
    </Layout>
  );
}
