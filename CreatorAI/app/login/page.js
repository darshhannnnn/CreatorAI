"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import { loginSchema, signupSchema } from "@/lib/validations/auth";
import PasswordStrengthIndicator from "@/components/PasswordStrengthIndicator";
import AppNav from "@/components/AppNav";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Mail, Lock, Eye, EyeOff,
  Chrome, Loader2
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    name: ""
  });

  const validateForm = () => {
    setFieldErrors({});

    const result = isLogin
      ? loginSchema.safeParse({
          email: formData.email,
          password: formData.password,
        })
      : signupSchema.safeParse({
          name: formData.name,
          email: formData.email,
          password: formData.password,
          confirmPassword: formData.confirmPassword,
        });

    if (result.success) return true;

    // zod v4 reports validation problems in `issues`
    const errors = {};
    result.error.issues.forEach((issue) => {
      const field = issue.path[0];
      if (field && !errors[field]) errors[field] = issue.message;
    });
    setFieldErrors(errors);
    toast.error(result.error.issues[0]?.message || "Please check the form");
    return false;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsLoading(true);
    const toastId = toast.loading(isLogin ? "Signing in..." : "Creating account...");

    try {
      const result = await signIn("credentials", {
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        name: formData.name?.trim(),
        mode: isLogin ? "signin" : "signup",
        redirect: false
      });

      if (result?.error) {
        toast.error(result.error, { id: toastId });
        setIsLoading(false);
        return;
      }

      if (result?.ok) {
        toast.success(
          isLogin ? "Welcome back!" : "Account created successfully!",
          { id: toastId }
        );

        // Small delay for better UX
        setTimeout(() => {
          // Redirect all users to dashboard
          router.push("/dashboard");
          router.refresh();
        }, 500);
      }
    } catch (err) {
      console.error("Auth error:", err);
      toast.error("An unexpected error occurred. Please try again.", { id: toastId });
      setIsLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setIsLoading(true);
    const toastId = toast.loading("Redirecting to Google...");

    try {
      // Pass a custom callbackUrl that we'll handle in the callback
      await signIn("google", {
        callbackUrl: "/dashboard" // Default to onboarding, will be redirected if KYC complete
      });
    } catch (err) {
      console.error("Google auth error:", err);
      toast.error("Failed to sign in with Google. Please try again.", { id: toastId });
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value
    });
    // Clear field error when user starts typing
    if (fieldErrors[name]) {
      setFieldErrors({
        ...fieldErrors,
        [name]: undefined
      });
    }
  };

  return (
    <main className="relative min-h-screen w-full bg-background">
      <AppNav />

      <div className="grid min-h-screen w-full pt-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Left: dark stage, same language as the landing hero */}
        <section className="relative hidden overflow-hidden bg-night text-[#f7f7f5] md:flex md:items-center">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_50%,rgba(255,118,66,.16)_0,transparent_38%),radial-gradient(circle_at_50%_-10%,rgba(255,180,84,.08)_0,transparent_42%)]" />
          <div aria-hidden="true" className="dot-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(60%_60%_at_72%_50%,#000_15%,transparent_72%)]" />
          <div className="relative mx-auto w-full max-w-[520px] px-10 py-16">
            <p className="mb-[18px] flex items-center gap-[9px] text-[11px] font-extrabold uppercase tracking-[.14em] text-[#b7bbca]">
              <span aria-hidden="true" className="live-dot" /> AI-powered creator operations
            </p>
            <h1 className="mb-[26px] text-[clamp(2.8rem,4.6vw,4.4rem)] leading-[.98] tracking-[-.045em]">
              Create once.<br /><em className="italic text-[#aab4ff]">Publish everywhere.</em>
            </h1>
            <p className="max-w-[440px] text-[17px] text-[#b5b7c1]">
              Turn ideas, scripts, and raw footage into platform-ready content—without losing creative control.
            </p>
            <ul className="mt-7 list-none p-0">
              {[
                "Connect scripts with raw footage",
                "Long-form footage in, short-form clips out",
                "Hooks, captions and rewrites in your voice",
                "AI suggestions stay fully editable",
              ].map((item) => (
                <li key={item} className="border-t border-white/[.09] py-3 text-[15px] text-[#dfe0e7] last:border-b">
                  <span aria-hidden="true" className="mr-[11px] text-[#6ae7bd]">✓</span>{item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Right: form on paper / night */}
        <section className="flex items-center justify-center px-4 py-12 sm:px-8">
          <div className="w-full max-w-[440px]">
            <div className="mb-8">
              <p className="section-label mb-3">{isLogin ? "Welcome back" : "Get started"}</p>
              <h2 className="text-[clamp(2.2rem,3.4vw,3rem)] leading-[1.02] tracking-[-.045em]">
                {isLogin ? <>Sign in to <em className="display-em">CreatorAI</em></> : <>Create your <em className="display-em">workspace</em></>}
              </h2>
              <p className="mt-3 text-[15px] text-muted-foreground">
                {isLogin
                  ? "Pick up your content workflows exactly where you left them."
                  : "Create an account to start creating with AI."}
              </p>
            </div>
          <Card className="gap-0 rounded-[22px] border-border bg-card py-0 shadow-[0_24px_50px_-30px_rgba(24,25,29,.35)] dark:shadow-[0_24px_75px_rgba(0,0,0,.4)]">
            <CardContent className="p-6 sm:p-7">
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Name field - only for signup */}
                {!isLogin && (
                  <div className="space-y-2">
                    <Label htmlFor="name" className="">Full Name</Label>
                    <Input
                      id="name"
                      name="name"
                      type="text"
                      placeholder="John Doe"
                      value={formData.name}
                      onChange={handleChange}
                      disabled={isLoading}
                      required={!isLogin}
                      className={` ${fieldErrors.name ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                    />
                    {fieldErrors.name && (
                      <p className="text-xs text-destructive">{fieldErrors.name}</p>
                    )}
                  </div>
                )}

                {/* Email field */}
                <div className="space-y-2">
                  <Label htmlFor="email" className="">
                    Email {!isLogin && <span className="text-muted-foreground text-xs">(Use your business email)</span>}
                  </Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="john@yourcompany.com"
                      value={formData.email}
                      onChange={handleChange}
                      disabled={isLoading}
                      className={`pl-10 ${fieldErrors.email ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                      required
                    />
                  </div>
                  {fieldErrors.email && (
                    <p className="text-xs text-destructive">{fieldErrors.email}</p>
                  )}
                </div>

                {/* Password field */}
                <div className="space-y-2">
                  <Label htmlFor="password" className="">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={formData.password}
                      onChange={handleChange}
                      disabled={isLoading}
                      className={`pl-10 pr-10 ${fieldErrors.password ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      disabled={isLoading}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="text-xs text-destructive">{fieldErrors.password}</p>
                  )}

                  {/* Password strength indicator - only show during signup */}
                  {!isLogin && formData.password && (
                    <PasswordStrengthIndicator password={formData.password} />
                  )}
                </div>

                {/* Confirm Password - only for signup */}
                {!isLogin && (
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword" className="">Confirm Password</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        disabled={isLoading}
                        className={`pl-10 ${fieldErrors.confirmPassword ? 'border-red-500 focus-visible:ring-red-500' : ''}`}
                        required={!isLogin}
                      />
                    </div>
                    {fieldErrors.confirmPassword && (
                      <p className="text-xs text-destructive">{fieldErrors.confirmPassword}</p>
                    )}
                  </div>
                )}

                {/* TODO: Add forgot password page before re-enabling this link */}

                {/* Submit Button */}
                <Button
                  type="submit"
                  className="bg-primary text-primary-foreground hover:bg-primary/90 btn-glow w-full"
                  size="lg"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Please wait...
                    </>
                  ) : (
                    isLogin ? "Sign In" : "Create Account"
                  )}
                </Button>

                {/* Divider */}
                <div className="relative my-6">
                  <Separator />
                  <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">
                    Or continue with
                  </span>
                </div>

                {/* Social Login */}
                <div className="grid grid-cols-1 gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleGoogleAuth}
                    disabled={isLoading}
                  >
                    <Chrome className="w-4 h-4 mr-2" />
                    Google
                  </Button>
                </div>

                {/* Toggle Login/Signup */}
                <p className="text-center text-sm text-muted-foreground mt-6">
                  {isLogin ? "Don't have an account? " : "Already have an account? "}
                  <button
                    type="button"
                    onClick={() => {
                      setIsLogin(!isLogin);
                      setFieldErrors({});
                      setFormData({ email: "", password: "", confirmPassword: "", name: "" });
                    }}
                    className="text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300 font-medium"
                    disabled={isLoading}
                  >
                    {isLogin ? "Sign up" : "Sign in"}
                  </button>
                </p>
              </form>
            </CardContent>
          </Card>
          </div>
        </section>
      </div>
    </main>
  );
}
