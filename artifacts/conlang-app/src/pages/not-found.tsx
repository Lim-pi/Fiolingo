import { Link } from "wouter";
import { Illustration } from "@/components/illustration";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <Layout>
      <div className="mx-auto max-w-md space-y-4 py-16 text-center">
        <Illustration name="lost" />
        <h1 className="font-serif text-3xl font-bold tracking-tight">Page not found</h1>
        <p className="text-muted-foreground">That page doesn&rsquo;t exist.</p>
        <Button asChild>
          <Link href="/">Back home</Link>
        </Button>
      </div>
    </Layout>
  );
}
