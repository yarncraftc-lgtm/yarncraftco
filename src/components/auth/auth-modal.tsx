"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { YarnCraftMark } from "@/components/brand/yarncraftco-logo";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.string().trim().email("Please enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type LoginValues = z.infer<typeof loginSchema>;
type SignupValues = z.infer<typeof signupSchema>;

export function AuthModal({
  open,
  onOpenChange,
  defaultTab = "signin",
  callbackUrl,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: "signin" | "signup";
  callbackUrl?: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"signin" | "signup">(defaultTab);
  const [isSubmitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(defaultTab);
    }
  }, [open, defaultTab]);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const handleLogin = loginForm.handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      const response = await signIn("credentials", {
        email: values.email,
        password: values.password,
        redirect: false,
      });

      if (response?.error) {
        toast.error("Sign in failed", { description: response.error });
        return;
      }

      toast.success("Welcome back!");
      loginForm.reset();
      onOpenChange(false);
      if (callbackUrl && callbackUrl.startsWith("/")) {
        router.push(callbackUrl);
      }
      router.refresh();
    } catch (error) {
      toast.error("Sign in failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setSubmitting(false);
    }
  });

  const handleSignup = signupForm.handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Sign up failed", { description: data.error ?? "Could not create account" });
        return;
      }

      const loginRes = await signIn("credentials", {
        email: values.email,
        password: values.password,
        redirect: false,
      });

      if (loginRes?.error) {
        toast.success("Account created! Please sign in.");
        setTab("signin");
        return;
      }

      toast.success("Account created! Welcome to YarnCraftCo.");
      signupForm.reset();
      onOpenChange(false);
      if (callbackUrl && callbackUrl.startsWith("/")) {
        router.push(callbackUrl);
      }
      router.refresh();
    } catch (error) {
      toast.error("Sign up failed", {
        description: error instanceof Error ? error.message : "Something went wrong",
      });
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[calc(100%-2rem)] max-w-md rounded-2xl border-[#EAEAEA] bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <DialogHeader className="space-y-1 text-left">
            <div className="flex items-center gap-2.5">
              <YarnCraftMark className="h-7 w-7" />
              <DialogTitle className="font-serif text-xl text-[#222222]">
                {tab === "signin" ? "Sign in to YarnCraftCo" : "Create your account"}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-[#595959]">
              {tab === "signin"
                ? "Access your digital downloads and write verified reviews."
                : "Save your downloads and unlock verified product reviews."}
            </DialogDescription>
          </DialogHeader>

          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F5] text-[#222222] transition-colors hover:bg-[#EAEAEA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean Pill Switcher */}
        <div className="mt-2 grid grid-cols-2 rounded-full bg-[#F5F5F5] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab("signin")}
            className={`rounded-full py-2 transition-all ${
              tab === "signin"
                ? "bg-white text-[#222222] shadow-sm"
                : "text-[#595959] hover:text-[#222222]"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setTab("signup")}
            className={`rounded-full py-2 transition-all ${
              tab === "signup"
                ? "bg-white text-[#222222] shadow-sm"
                : "text-[#595959] hover:text-[#222222]"
            }`}
          >
            Create account
          </button>
        </div>

        {tab === "signin" ? (
          <form className="mt-3 space-y-4" onSubmit={handleLogin} noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="modal-login-email">Email</Label>
              <Input
                id="modal-login-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                className="h-11 rounded-xl"
                {...loginForm.register("email")}
              />
              {loginForm.formState.errors.email && (
                <p className="text-xs text-destructive">
                  {loginForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="modal-login-password">Password</Label>
              <Input
                id="modal-login-password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                className="h-11 rounded-xl"
                {...loginForm.register("password")}
              />
              {loginForm.formState.errors.password && (
                <p className="text-xs text-destructive">
                  {loginForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="h-11 w-full rounded-full bg-[#222222] text-sm font-semibold text-white hover:bg-[#3a3a3a]"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in...</span>
                </span>
              ) : (
                "Sign In"
              )}
            </Button>
          </form>
        ) : (
          <form className="mt-3 space-y-4" onSubmit={handleSignup} noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="modal-signup-name">Full Name</Label>
              <Input
                id="modal-signup-name"
                autoComplete="name"
                placeholder="Your name"
                className="h-11 rounded-xl"
                {...signupForm.register("name")}
              />
              {signupForm.formState.errors.name && (
                <p className="text-xs text-destructive">
                  {signupForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="modal-signup-email">Email</Label>
              <Input
                id="modal-signup-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                className="h-11 rounded-xl"
                {...signupForm.register("email")}
              />
              {signupForm.formState.errors.email && (
                <p className="text-xs text-destructive">
                  {signupForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="modal-signup-password">Password (min. 8 characters)</Label>
              <Input
                id="modal-signup-password"
                type="password"
                autoComplete="new-password"
                placeholder="Create a strong password"
                className="h-11 rounded-xl"
                {...signupForm.register("password")}
              />
              {signupForm.formState.errors.password && (
                <p className="text-xs text-destructive">
                  {signupForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              className="h-11 w-full rounded-full bg-[#222222] text-sm font-semibold text-white hover:bg-[#3a3a3a]"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Creating account...</span>
                </span>
              ) : (
                "Create Account"
              )}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
