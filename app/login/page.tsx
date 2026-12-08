"use client";

import { useState, useEffect, FormEvent, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import SEO from "../components/SEO";
import api from "../utils/api";
import { forgotPassword, verifyAdminOTP } from "../api/userApi";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, setUserFromTokens, isAuthenticated } = useAuth();

  const [step, setStep] = useState<"email" | "password" | "signup" | "verify-otp">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullname, setFullname] = useState("");
  const [phone, setPhone] = useState("");
  const [userRole, setUserRole] = useState<"student" | "teacher">("student");
  const [signupOtp, setSignupOtp] = useState("");
  const [isResendingOtp, setIsResendingOtp] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [showOTP, setShowOTP] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [isVerifyingOTP, setIsVerifyingOTP] = useState(false);

  const queryRedirect = searchParams?.get("redirect");
  const [targetRedirect, setTargetRedirect] = useState<string>("/");
  const error = searchParams?.get("error");
  const messageParam = searchParams?.get("message");

  useEffect(() => {
    if (queryRedirect) {
      setTargetRedirect(queryRedirect);
      if (typeof window !== "undefined") {
        sessionStorage.setItem("payment_redirect", queryRedirect);
      }
    } else if (typeof window !== "undefined") {
      const saved = sessionStorage.getItem("payment_redirect");
      if (saved) {
        setTargetRedirect(saved);
      }
    }
  }, [queryRedirect]);

  useEffect(() => {
    if (error === "not_approved") {
      setMessage(
        "Your account is pending admin approval. Please contact support.",
      );
    } else if (error === "account_suspended") {
      setMessage("Your account has been deactivated. Please contact support.");
    }
  }, [error]);

  useEffect(() => {
    if (messageParam) setMessage(messageParam);
  }, [messageParam]);

  useEffect(() => {
    if (isAuthenticated) {
      const dest =
        targetRedirect && targetRedirect !== "/"
          ? targetRedirect
          : queryRedirect || "/";
      router.replace(dest);
    }
  }, [isAuthenticated, targetRedirect, queryRedirect, router]);

  const handleCheckEmail = async (e: FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      newErrors.email = "Email is required";
    } else if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(trimmedEmail)) {
      newErrors.email = "Invalid email address";
    }
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setIsLoading(true);
    setMessage("");
    try {
      const res = await api.post("/auth/check-email", { email: trimmedEmail });
      if (res.data?.exists) {
        if (res.data?.isActive === false) {
          setMessage("Your account has been deactivated. Please contact support.");
          return;
        }
        setStep("password");
      } else {
        setStep("signup");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to verify email");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};
    if (!fullname.trim()) newErrors.fullname = "Full name is required";
    if (!phone.trim() || phone.replace(/\D/g, "").length < 10) {
      newErrors.phone = "Valid phone number is required";
    }
    if (!password || password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
    }
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setIsLoading(true);
    try {
      await api.post("/auth/register", {
        fullname: fullname.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        role: userRole,
        password,
        department: "General",
      });
      toast.success("OTP sent to your email. Please verify to continue.");
      setStep("verify-otp");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create account");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifySignupOTP = async (e: FormEvent) => {
    e.preventDefault();
    if (!signupOtp.trim()) {
      setErrors({ signupOtp: "OTP is required" });
      return;
    }
    setIsLoading(true);
    try {
      const res = await api.post("/auth/verify-otp", {
        email: email.trim().toLowerCase(),
        otp: signupOtp.trim(),
      });
      if (res.data?.success && res.data?.token && res.data?.user) {
        setUserFromTokens(res.data.token, res.data.refreshToken, res.data.user);
        toast.success("Account verified & logged in!");
        const dest =
          targetRedirect && targetRedirect !== "/"
            ? targetRedirect
            : queryRedirect || "/";
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("payment_redirect");
        }
        router.replace(dest);
      } else {
        toast.error(res.data?.message || "OTP verification failed");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Invalid or expired OTP");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendSignupOTP = async () => {
    setIsResendingOtp(true);
    try {
      await api.post("/auth/resend-otp", { email: email.trim().toLowerCase() });
      toast.success("OTP resent to your email");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to resend OTP");
    } finally {
      setIsResendingOtp(false);
    }
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!email.trim()) {
      newErrors.email = "Email is required";
    } else {
      const emailRegex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
      if (!emailRegex.test(email)) {
        newErrors.email = "Invalid email address";
      }
    }
    if (!password) newErrors.password = "Password is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsLoading(true);
    try {
      const result = await login(email.trim().toLowerCase(), password);
      if (result?.requiresOTP) {
        setShowOTP(true);
        setAdminEmail(result.email);
        toast.success("OTP sent to your email for admin verification");
        return;
      }
      if (result?.success && result?.user) {
        const dest =
          targetRedirect && targetRedirect !== "/"
            ? targetRedirect
            : queryRedirect || "/";
        const redirectTo =
          result.user.role === "admin" ? "/admin/dashboard" : dest;
        toast.success("Login successful!");
        router.replace(redirectTo);
      }
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Login failed. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleOTPSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length !== 6) {
      toast.error("Please enter a valid 6-digit OTP");
      return;
    }
    setIsVerifyingOTP(true);
    try {
      const response = await verifyAdminOTP(adminEmail, otp);
      if (response.success) {
        setUserFromTokens(response.token, response.refreshToken, response.user);
        toast.success("Admin login verified successfully!");
        router.replace("/admin/dashboard");
      }
    } catch (error: any) {
      toast.error(
        error?.message || "OTP verification failed. Please try again.",
      );
    } finally {
      setIsVerifyingOTP(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      toast.error("Please enter your email");
      return;
    }
    setIsSendingReset(true);
    try {
      const response = await forgotPassword(forgotEmail.trim().toLowerCase());
      toast.success(
        response.message || "Password reset email sent successfully!",
      );
      setShowForgotPassword(false);
    } catch (error: any) {
      toast.error(
        error?.message || "Failed to send reset email. Please try again.",
      );
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <>
      <SEO
        title="Inxyme Login | Access Your Learning Dashboard"
        description="Log in to your Inxyme account to access courses, learning resources and your personalized dashboard to continue your learning journey."
        keywords="Inxyme login, Inxyme student login, student dashboard, online learning login, access courses, Inxyme courses, learning dashboard, online courses"
        robots="noindex, nofollow"
      />
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-500 to-blue-500 p-4">
        <div className="w-full max-w-4xl bg-white rounded-xl shadow-lg overflow-hidden grid md:grid-cols-2">
          <div className="bg-gradient-to-br from-orange-500 to-blue-500 text-white flex flex-col justify-center p-8 relative">
            <Link href="/" className="text-white absolute top-4 left-8">
              <svg
                className="w-6 h-6"
                fill="currentColor"
                viewBox="0 0 20 20"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M10.707 1.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 9.414V17a1 1 0 001 1h3a1 1 0 001-1v-3h2v3a1 1 0 001 1h3a1 1 0 001-1V9.414l.293.293a1 1 0 001.414-1.414l-7-7z" />
              </svg>
            </Link>
            <h1 className="text-3xl font-bold mb-4">Welcome to Inxyme</h1>
            <p className="text-sm opacity-90">
              To make high-quality education accessible online, helping learners
              gain practical, job-ready skills in trending domains.
            </p>
          </div>
          <div className="p-8 flex flex-col justify-center">
            {message && (
              <div
                className={`mb-4 p-3 rounded text-sm ${
                  error
                    ? "bg-red-100 text-red-700"
                    : "bg-blue-100 text-blue-700"
                }`}
              >
                {message}
              </div>
            )}
            <h2 className="text-center text-xl font-semibold text-gray-800 mb-6">
              {step === "email"
                ? "Login or Sign Up"
                : step === "password"
                  ? "Enter your Password"
                  : step === "signup"
                    ? "Create your account"
                    : "Verify your Email"}
            </h2>

            {step === "email" && (
              <form onSubmit={handleCheckEmail} className="space-y-3">
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-black mb-1"
                  >
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 text-black rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                    autoFocus
                  />
                  {errors.email && (
                    <p className="text-red-500 text-xs mt-1">{errors.email}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-blue-500 text-white py-2 rounded-md hover:bg-blue-600 transition"
                >
                  {isLoading ? "Checking..." : "Continue"}
                </button>
              </form>
            )}

            {step === "password" && (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="flex items-center justify-between text-xs bg-gray-50 px-3 py-2 rounded border">
                  <span className="text-gray-700 truncate">{email}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setPassword("");
                      setErrors({});
                    }}
                    className="text-blue-600 hover:underline ml-2 shrink-0"
                  >
                    Change
                  </button>
                </div>
                <div>
                  <label
                    htmlFor="password"
                    className="block text-sm font-medium text-black mb-1"
                  >
                    Enter your Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md text-black bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                    autoFocus
                  />
                  {errors.password && (
                    <p className="text-red-500 text-xs mt-1">{errors.password}</p>
                  )}
                </div>
                <div className="flex items-center justify-between text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setShowForgotPassword(true);
                    }}
                    className="text-blue-500 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-blue-500 text-white py-2 rounded-md hover:bg-blue-600 transition"
                >
                  {isLoading ? "Signing in..." : "Login"}
                </button>
              </form>
            )}

            {step === "signup" && (
              <form onSubmit={handleSignupSubmit} className="space-y-3">
                <div className="flex items-center justify-between text-xs bg-gray-50 px-3 py-2 rounded border">
                  <span className="text-gray-700 truncate">{email}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setErrors({});
                    }}
                    className="text-blue-600 hover:underline ml-2 shrink-0"
                  >
                    Change
                  </button>
                </div>
                <div>
                  <label
                    htmlFor="fullname"
                    className="block text-sm font-medium text-black mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="fullname"
                    type="text"
                    placeholder="Enter your full name"
                    value={fullname}
                    onChange={(e) => setFullname(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md text-black bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                    autoFocus
                  />
                  {errors.fullname && (
                    <p className="text-red-500 text-xs mt-1">{errors.fullname}</p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="phone"
                    className="block text-sm font-medium text-black mb-1"
                  >
                    Phone Number
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    placeholder="Enter your phone number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md text-black bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                  {errors.phone && (
                    <p className="text-red-500 text-xs mt-1">{errors.phone}</p>
                  )}
                </div>
                <div>
                  <span className="block text-sm font-medium text-black mb-1">
                    I am a
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setUserRole("student")}
                      className={`py-2 px-3 rounded-md border text-sm font-medium transition ${
                        userRole === "student"
                          ? "bg-blue-500 text-white border-blue-500"
                          : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      Student
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserRole("teacher")}
                      className={`py-2 px-3 rounded-md border text-sm font-medium transition ${
                        userRole === "teacher"
                          ? "bg-blue-500 text-white border-blue-500"
                          : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      Teacher
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="signup-password"
                    className="block text-sm font-medium text-black mb-1"
                  >
                    Create Password
                  </label>
                  <div className="relative">
                    <input
                      id="signup-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Create password (min 6 chars)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-4 py-2 pr-10 border border-gray-300 rounded-md text-black bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                    >
                      {showPassword ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-red-500 text-xs mt-1">{errors.password}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-blue-500 text-white py-2 rounded-md hover:bg-blue-600 transition"
                >
                  {isLoading ? "Sending OTP..." : "Continue & Send OTP"}
                </button>
              </form>
            )}

            {step === "verify-otp" && (
              <form onSubmit={handleVerifySignupOTP} className="space-y-3">
                <p className="text-xs text-gray-600">
                  We have sent a verification OTP to{" "}
                  <span className="font-medium text-gray-800">{email}</span>.
                </p>
                <div>
                  <label
                    htmlFor="signup-otp"
                    className="block text-sm font-medium text-black mb-1"
                  >
                    Enter OTP
                  </label>
                  <input
                    id="signup-otp"
                    type="text"
                    inputMode="numeric"
                    placeholder="Enter 6-digit OTP"
                    value={signupOtp}
                    onChange={(e) => setSignupOtp(e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-md text-black bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
                    autoFocus
                  />
                  {errors.signupOtp && (
                    <p className="text-red-500 text-xs mt-1">{errors.signupOtp}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-blue-500 text-white py-2 rounded-md hover:bg-blue-600 transition"
                >
                  {isLoading ? "Verifying..." : "Verify & Login"}
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleResendSignupOTP}
                    disabled={isResendingOtp}
                    className="text-sm text-blue-500 hover:underline"
                  >
                    {isResendingOtp ? "Resending..." : "Resend OTP"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {showOTP && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4 text-gray-800">
              Admin Login Verification
            </h3>
            <p className="text-gray-600 mb-4">
              Enter the OTP sent to your email for admin verification.
            </p>
            <form onSubmit={handleOTPSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="otp"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  OTP Code
                </label>
                <input
                  id="otp"
                  type="text"
                  value={otp}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setOtp(value);
                  }}
                  maxLength={6}
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400 text-center text-2xl tracking-widest"
                  placeholder="Enter 6-digit OTP"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowOTP(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingOTP || otp.length !== 6}
                  className="flex-1 bg-blue-500 text-white py-2 rounded-md hover:bg-blue-600 transition disabled:opacity-50"
                >
                  {isVerifyingOTP ? "Verifying..." : "Verify OTP"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showForgotPassword && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4 text-gray-800">
              Reset Password
            </h3>
            <p className="text-gray-600 mb-4">
              Enter your email address and we&apos;ll send you a link to reset
              your password.
            </p>
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label
                  htmlFor="forgot-email"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  placeholder="Enter your email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSendingReset}
                  className="flex-1 bg-blue-500 text-white py-2 rounded-md hover:bg-blue-600 transition disabled:opacity-50"
                >
                  {isSendingReset ? "Sending..." : "Send Reset Link"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-500 to-blue-500 p-4 text-white">
          Loading...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
