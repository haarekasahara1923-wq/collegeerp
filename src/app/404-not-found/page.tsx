import Link from "next/link";

export default function GenericNotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
      <div className="text-center space-y-4">
        <h1 className="text-5xl font-bold text-slate-900 dark:text-slate-100">404</h1>
        <p className="text-slate-600 dark:text-slate-400">
          The page you are looking for could not be found.
        </p>
        <Link
          href="/"
          className="inline-block rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Go Home
        </Link>
      </div>
    </div>
  );
}
