"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";

export default function LoginPage() {
  const { signInWithGoogle } = useAuth();
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <div>
        <h1 className="text-4xl font-bold text-[color:var(--foreground)]">역단어장</h1>
        <p className="mt-2 text-[color:var(--muted)]">
          단어를 보면 뜻을 떠올려 적는, 거꾸로 된 단어 시험장.
        </p>
      </div>
      <button onClick={handleClick} className="btn-primary w-full px-4 py-3">
        Google로 계속하기
      </button>
      {error && <p className="text-sm text-red-500">{error}</p>}
    </main>
  );
}
