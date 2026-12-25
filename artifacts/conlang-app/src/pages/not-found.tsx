import { Link } from "wouter";
import { Compass } from "lucide-react";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <Layout>
      <div className="mx-auto max-w-md space-y-4 py-16 text-center">
        <Compass className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="font-serif text-3xl font-bold tracking-tight">Page not found</h1>
        <p className="text-muted-foreground">That page doesn&rsquo;t exist, or it was moved.</p>
        <Button asChild>
          <Link href="/">Back to the dashboard</Link>
        </Button>
      </div>
    </Layout>
  );
}
