import Link from "next/link";

export default function SignInPrompt({ action }: { action: string }) {
  return (
    <div className="notice">
      <p className="font-semibold">Sign in to {action}.</p>
      <p className="mt-1 text-muted">
        Browsing the leaderboard and cities doesn’t need an account.
      </p>
      <Link href="/login" className="btn btn-primary mt-4">
        Sign in or create an account
      </Link>
    </div>
  );
}
