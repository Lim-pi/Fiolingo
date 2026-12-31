import { Link, useParams } from "wouter";
import { Illustration } from "@/components/illustration";
import { useGetUserProfile, getGetUserProfileQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@workspace/auth-web";
import { Layout } from "@/components/layout";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Globe, MessageSquare, UserRound } from "lucide-react";
import NotFound from "@/pages/not-found";

export default function ProfilePage() {
  const { id = "" } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { data: profile, isLoading, isError } = useGetUserProfile(id, {
    query: { enabled: !!id, queryKey: getGetUserProfileQueryKey(id), retry: false },
  });

  if (isError) return <NotFound />;

  const initials = profile?.displayName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
  const isMe = !!user && user.id === id;
  const joined = profile?.joinedAt
    ? new Date(profile.joinedAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : null;

  return (
    <Layout>
      <div className="mx-auto max-w-3xl space-y-8 animate-in fade-in duration-500">
        <header className="flex items-center gap-5">
          {isLoading ? (
            <Skeleton className="h-20 w-20 rounded-full" />
          ) : profile?.profileImageUrl ? (
            <img
              src={profile.profileImageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-full border border-border object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-2xl font-semibold text-primary"
            >
              {initials || <UserRound className="h-8 w-8" />}
            </div>
          )}
          <div className="min-w-0">
            {isLoading ? (
              <Skeleton className="h-8 w-48" />
            ) : (
              <h1 className="truncate font-serif text-3xl font-bold tracking-tight">{profile?.displayName}</h1>
            )}
            <p className="mt-1 text-sm text-muted-foreground">
              {joined ? `Learning on Fiolingo since ${joined}` : "\u00a0"}
              {isMe && (
                <>
                  {" · "}
                  <Link href="/account" className="text-primary hover:underline">Your account</Link>
                </>
              )}
            </p>
          </div>
        </header>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Public languages</h2>
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Skeleton className="h-28 rounded-xl" />
              <Skeleton className="h-28 rounded-xl" />
            </div>
          ) : profile && profile.languages.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {profile.languages.map((language) => (
                <Link key={language.id} href={`/languages/${language.id}`}>
                  <Card className="group flex h-full cursor-pointer flex-col p-5 shadow-sm transition hover:border-primary/50 hover:shadow-md">
                    <h3 className="font-serif text-xl font-semibold transition-colors group-hover:text-primary">
                      {language.name}
                    </h3>
                    {language.description && (
                      <p className="mt-2 line-clamp-2 flex-1 text-sm text-muted-foreground">{language.description}</p>
                    )}
                    <div className="mt-4 flex items-center gap-1.5 border-t border-border/50 pt-3 text-xs text-muted-foreground">
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span className="font-medium text-foreground">{language.questionCount ?? 0}</span> {language.questionCount === 1 ? "question" : "questions"}
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              <Illustration name="book" className="mb-2 h-24" />
              {isMe ? "You haven't published a language yet. Switch one to public to share it here." : "No public languages yet."}
            </div>
          )}
        </section>
      </div>
    </Layout>
  );
}
