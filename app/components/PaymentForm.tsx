"use client";

import { useState, useEffect, useRef, useId, ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast";
import Link from "next/link";
import { FaSearch, FaChevronDown, FaTimes, FaEye, FaEyeSlash } from "react-icons/fa";
import api from "../utils/api";
import { loadRazorpay, initRazorpayPayment } from "../utils/razorpay";
import { useAuth } from "../context/AuthContext";

interface PaymentFormProps {
  onClose: () => void;
  initialData?: any;
  courseId?: string;
  courseName?: string;
  price?: number;
}

type PaymentTypeOption = "full" | "registration" | "another";

interface PaymentFormData {
  name: string;
  email: string;
  countryCode: string;
  phone: string;
  course: string;
  coursePrice: string;
  paymentAmount: string;
  paymentNote: string;
  terms: boolean;
}

const countryCodes = [
  { code: "+91", name: "India" },
  { code: "+1", name: "USA" },
  { code: "+44", name: "UK" },
  { code: "+61", name: "Australia" },
  { code: "+65", name: "Singapore" },
  { code: "+971", name: "UAE" },
  { code: "+86", name: "China" },
];

export default function PaymentForm({
  onClose,
  initialData = {},
  courseId,
  courseName,
  price,
}: PaymentFormProps) {
  const router = useRouter();
  const { currentUser, updateUser, login, setUserFromTokens } = useAuth();

  const isCompanyRegistration = initialData?.isCompanyRegistration ?? false;
  const companyAmount = initialData?.amount ?? 0;

  const [paymentType, setPaymentType] = useState<PaymentTypeOption>("full");
  const formInstanceId = useId();
  const paymentAmountInputRef = useRef<HTMLInputElement>(null);
  const [discountApplied, setDiscountApplied] = useState(false);
  const [isRazorpayLoaded, setIsRazorpayLoaded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authStep, setAuthStep] = useState<"none" | "login" | "signup" | "otp">("none");
  const [authPassword, setAuthPassword] = useState("");
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authRole, setAuthRole] = useState<"student" | "teacher">("student");
  const [authOtp, setAuthOtp] = useState("");
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  // Courses state for searchable dropdown
  const [coursesList, setCoursesList] = useState<any[]>([]);
  const [isLoadingCourses, setIsLoadingCourses] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [courseSearch, setCourseSearch] = useState(courseName || initialData?.course || "");
  const [selectedCourseIdState, setSelectedCourseIdState] = useState<string>(
    courseId || "",
  );
  const [selectedCoursePrice, setSelectedCoursePrice] = useState<number | null>(
    price !== undefined && price !== null ? Number(price) : null,
  );
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [formData, setFormData] = useState<PaymentFormData>(() => {
    const data = initialData || {};
    return {
      name: data.name || currentUser?.fullname || currentUser?.name || "",
      email: data.email || currentUser?.email || "",
      countryCode: data.countryCode || "+91",
      phone: data.phone
        ? String(data.phone).replace(/^\+91/, "")
        : currentUser?.phone
          ? currentUser.phone.replace(/^\+91/, "")
          : "",
      course: courseName || data.course || "",
      coursePrice: price
        ? String(Number(price))
        : data.amount
          ? String(Number(data.amount))
          : "",
      paymentAmount: price
        ? String(Number(price))
        : data.amount
          ? String(Number(data.amount))
          : "",
      paymentNote: data.paymentNote || "",
      terms: false,
    };
  });

  const effectivePrice =
    price !== undefined && price !== null
      ? Number(price)
      : selectedCoursePrice;

  const findMatchedSnapshot = (
    targetCourseId: string | undefined,
    targetCourseName: string | undefined,
  ) => {
    if (!currentUser) return null;
    const tid = targetCourseId ? String(targetCourseId) : "";
    const ttitle = String(targetCourseName || "").trim().toLowerCase();
    const list = Array.isArray(currentUser.courseDiscounts)
      ? currentUser.courseDiscounts
      : [];
    if (tid) {
      const byId = list.find((item) => item?.courseId && String(item.courseId) === tid);
      if (byId && Number(byId.originalCoursePrice) > 0) return byId;
    }
    if (ttitle) {
      const byTitle = list.find(
        (item) =>
          item?.courseTitle &&
          String(item.courseTitle).trim().toLowerCase() === ttitle,
      );
      if (byTitle && Number(byTitle.originalCoursePrice) > 0) return byTitle;
    }
    if (
      Number(currentUser.discountCoursePrice) > 0 &&
      currentUser.discountedCoursePrice !== null &&
      currentUser.discountedCoursePrice !== undefined
    ) {
      const snapId = currentUser.discountCourseId ? String(currentUser.discountCourseId) : "";
      const snapTitle = String(currentUser.discountCourseTitle || "").trim().toLowerCase();
      if (
        (tid && snapId && tid === snapId) ||
        (ttitle && snapTitle && ttitle === snapTitle)
      ) {
        return {
          courseId: currentUser.discountCourseId,
          courseTitle: currentUser.discountCourseTitle,
          originalCoursePrice: Number(currentUser.discountCoursePrice),
          offeredPrice: Number(currentUser.discountedCoursePrice),
          discountAmount: Number(
            currentUser.discountAmount ||
              Math.max(
                0,
                Number(currentUser.discountCoursePrice) -
                  Number(currentUser.discountedCoursePrice),
              ),
          ),
          discountPercent: Number(currentUser.discount || 0),
        };
      }
    }
    return null;
  };

  const matchedSnapshot = findMatchedSnapshot(
    selectedCourseIdState || courseId,
    formData.course || courseSearch || courseName,
  );

  const displayBasePrice = matchedSnapshot
    ? Number(matchedSnapshot.originalCoursePrice)
    : Number(effectivePrice || 0);

  const computedUserDiscountAmount = matchedSnapshot
    ? Math.max(
        0,
        Number(
          (
            matchedSnapshot.originalCoursePrice - matchedSnapshot.offeredPrice
          ).toFixed(2),
        ),
      )
    : displayBasePrice > 0 && (currentUser?.discount ?? 0) > 0
      ? Math.round(displayBasePrice * ((currentUser?.discount ?? 0) / 100))
      : 0;

  const hasAvailableDiscount =
    Boolean(matchedSnapshot && computedUserDiscountAmount > 0) ||
    (currentUser?.discount ?? 0) > 0;

  const displayDiscountPercent = matchedSnapshot
    ? Number(Number(matchedSnapshot.discountPercent || currentUser?.discount || 0).toFixed(2))
    : Number(Number(currentUser?.discount || 0).toFixed(2));

  // Fetch courses list if courseName wasn't pre-provided
  useEffect(() => {
    if (!courseName) {
      const fetchCourses = async () => {
        setIsLoadingCourses(true);
        try {
          const response = await api.get("/courses", {
            params: {
              limit: 300,
              isPublished: "true",
              status: "published",
              fields: "_id,title,price,originalPrice,isFree,category",
            },
          });
          const list = response?.data?.data || response?.data || [];
          if (Array.isArray(list)) {
            const sorted = [...list].sort((a: any, b: any) =>
              (a.title || "").localeCompare(b.title || ""),
            );
            setCoursesList(sorted);
          }
        } catch (err) {
          console.error("Failed to load courses list for payment form", err);
        } finally {
          setIsLoadingCourses(false);
        }
      };
      fetchCourses();
    }
  }, [courseName]);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () =>
      document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    loadRazorpay().then((success) => {
      if (!success) toast.error("Failed to load payment gateway.");
      setIsRazorpayLoaded(success);
    });

    const fetchUser = async () => {
      try {
        const response = await api.get("/auth/profile");
        if (response.data?.user) {
          const u = response.data.user;
          updateUser({
            discount: u.discount || 0,
            discountCourseId: u.discountCourseId || null,
            discountCourseTitle: u.discountCourseTitle || "",
            discountCoursePrice: u.discountCoursePrice || 0,
            discountedCoursePrice:
              u.discountedCoursePrice !== undefined && u.discountedCoursePrice !== null
                ? Number(u.discountedCoursePrice)
                : null,
            discountAmount: u.discountAmount || 0,
            courseDiscounts: Array.isArray(u.courseDiscounts) ? u.courseDiscounts : [],
          });
        }
      } catch (error) {
        console.error("Error fetching profile:", error);
      }
    };

    fetchUser();
  }, [updateUser]);

  useEffect(() => {
    if (paymentType === "registration") {
      const fee = 2000;
      setFormData((prev) => ({ ...prev, paymentAmount: String(fee) }));
    } else if (paymentType === "full" && (displayBasePrice > 0 || (effectivePrice !== null && effectivePrice > 0))) {
      const baseTotal = displayBasePrice > 0 ? displayBasePrice : Number(effectivePrice || 0);
      if (discountApplied && hasAvailableDiscount) {
        const netTotal = matchedSnapshot
          ? Number(matchedSnapshot.offeredPrice)
          : Math.max(0, baseTotal - computedUserDiscountAmount);
        setFormData((prev) => ({
          ...prev,
          coursePrice: String(baseTotal),
          paymentAmount: String(netTotal),
        }));
      } else {
        const normalTotal = Number(effectivePrice || baseTotal);
        setFormData((prev) => ({
          ...prev,
          coursePrice: String(normalTotal),
          paymentAmount: String(normalTotal),
        }));
      }
    }
  }, [
    paymentType,
    effectivePrice,
    displayBasePrice,
    discountApplied,
    hasAvailableDiscount,
    computedUserDiscountAmount,
    matchedSnapshot,
  ]);

  const handlePaymentTypeChange = (nextType: PaymentTypeOption) => {
    setPaymentType(nextType);
    if (nextType !== "full") {
      setDiscountApplied(false);
    }
    if (nextType === "registration") {
      setFormData((prev) => ({ ...prev, paymentAmount: "2000" }));
    } else if (nextType === "another") {
      setFormData((prev) => ({ ...prev, paymentAmount: "" }));
      requestAnimationFrame(() => {
        paymentAmountInputRef.current?.focus();
      });
    } else if (nextType === "full" && effectivePrice !== null) {
      setFormData((prev) => ({
        ...prev,
        paymentAmount: String(Number(effectivePrice || 0)),
      }));
    }
  };

  const handleSelectCourse = (courseItem: any) => {
    const cPrice = courseItem.price ?? courseItem.originalPrice ?? 0;
    const numericPrice = Number(cPrice);
    setSelectedCourseIdState(courseItem._id || "");
    setSelectedCoursePrice(numericPrice);
    setCourseSearch(courseItem.title);
    setIsDropdownOpen(false);

    const itemSnapshot = findMatchedSnapshot(courseItem._id, courseItem.title);
    const activeBase = itemSnapshot ? Number(itemSnapshot.originalCoursePrice) : numericPrice;

    setFormData((prev) => {
      let newAmount = prev.paymentAmount;
      if (paymentType === "registration") {
        newAmount = "2000";
      } else if (paymentType === "another") {
        newAmount = prev.paymentAmount;
      } else if (activeBase > 0) {
        let total =
          discountApplied && itemSnapshot
            ? Number(itemSnapshot.offeredPrice)
            : numericPrice;
        if (discountApplied && !itemSnapshot && currentUser?.discount) {
          total = Math.max(
            0,
            numericPrice - Math.round(numericPrice * (currentUser.discount / 100)),
          );
        }
        newAmount = String(total);
      } else {
        newAmount = "0";
      }

      return {
        ...prev,
        course: courseItem.title,
        coursePrice: String(
          discountApplied && itemSnapshot ? activeBase : numericPrice,
        ),
        paymentAmount: newAmount,
      };
    });
  };

  const handleCourseInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCourseSearch(val);
    setFormData((prev) => ({ ...prev, course: val }));
    setIsDropdownOpen(true);
  };

  const handleClearCourse = () => {
    setCourseSearch("");
    setSelectedCourseIdState("");
    setSelectedCoursePrice(null);
    setFormData((prev) => ({
      ...prev,
      course: "",
      coursePrice: "",
      paymentAmount: paymentType === "another" ? prev.paymentAmount : "",
    }));
  };

  const filteredCourses = coursesList.filter((c: any) =>
    (c.title || "").toLowerCase().includes(courseSearch.toLowerCase()),
  );

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value, type } = e.target as any;
    const checked = (e.target as any).checked;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handlePhoneChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "");
    if (value.length <= 15) {
      setFormData((prev) => ({ ...prev, phone: value }));
    }
  };

  const initiateRazorpayPayment = async (orderData: any) => {
    const customNote = formData.paymentNote.trim();
    const resolvedInstallmentLabel = isCompanyRegistration
      ? "JobFair Registration Fee"
      : paymentType === "registration"
        ? "Registration Fee"
        : paymentType === "another"
          ? customNote || "Another Payment"
          : "Full Course Fee";

    const options = {
      key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
      amount: orderData.amount,
      currency: orderData.currency,
      name: "Inxyme",
      description: isCompanyRegistration
        ? "JobFair Registration Fee"
        : paymentType === "another"
          ? `${formData.course} - ${customNote || "Another Payment"}`
          : paymentType === "registration"
            ? `${formData.course} - Registration Fee`
            : `Payment for ${formData.course}`,
      order_id: orderData.id,
      handler: async (response: any) => {
        try {
          const paymentData = {
            orderId: orderData.id,
            paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
            name: formData.name,
            email: formData.email,
            phone: formData.countryCode + formData.phone,
            course: isCompanyRegistration
              ? "JobFair Registration"
              : formData.course,
            courseId: isCompanyRegistration
              ? null
              : selectedCourseIdState || courseId || null,
            paymentAmount: isCompanyRegistration
              ? companyAmount
              : parseFloat(formData.paymentAmount),
            paymentType: isCompanyRegistration ? "registration" : paymentType,
            installmentLabel: resolvedInstallmentLabel,
            notes:
              !isCompanyRegistration && paymentType === "another"
                ? customNote
                : "",
            address: "Not provided",
            userId: currentUser?._id || localStorage.getItem("userId") || null,
            isCompanyRegistration: isCompanyRegistration || false,
          };

          const verifyResponse = await api.post(
            "/payments/verify",
            paymentData,
          );

          if (verifyResponse.data.success) {
            toast.success("Payment successful!");

            if (isCompanyRegistration) {
              sessionStorage.removeItem("companyRegistration");
              router.push("/");
            } else {
              onClose();
            }

            setPaymentType("full");
            setDiscountApplied(false);
            setFormData({
              name: "",
              email: "",
              countryCode: "+91",
              phone: "",
              course: "",
              coursePrice: "",
              paymentAmount: "",
              paymentNote: "",
              terms: false,
            });
          } else {
            throw new Error(
              verifyResponse.data.message || "Payment verification failed",
            );
          }
        } catch (error: any) {
          console.error("Payment verification error:", error);
          toast.error(
            error.response?.data?.message ||
              "Error verifying payment. Please contact support.",
          );
        }
      },
      prefill: {
        name: formData.name,
        email: formData.email,
        contact: formData.countryCode + formData.phone,
      },
      theme: { color: "#4F46E5" },
    };

    const paymentObject = initRazorpayPayment(options);
    if (!paymentObject) {
      toast.error("Payment gateway not loaded. Please refresh the page.");
      return;
    }

    paymentObject.on("payment.failed", (response: any) => {
      toast.error(`Payment failed: ${response.error.description}`);
    });

    paymentObject.open();
  };

  const proceedToRazorpay = async () => {
    setIsSubmitting(true);
    try {
      const amount = isCompanyRegistration
        ? Math.round(companyAmount * 100)
        : Math.round(parseFloat(formData.paymentAmount) * 100);

      const response = await api.post("/payments/create-order", {
        amount,
        currency: "INR",
        receipt: `rcpt_${Date.now()}`,
        notes: {
          course: isCompanyRegistration
            ? "JobFair Registration"
            : formData.course,
          name: formData.name,
          email: formData.email,
          paymentType: isCompanyRegistration
            ? "company_registration"
            : paymentType,
          ...(!isCompanyRegistration &&
          paymentType === "another" &&
          formData.paymentNote.trim()
            ? { paymentNote: formData.paymentNote.trim() }
            : {}),
          isCompanyRegistration: isCompanyRegistration || false,
        },
      });

      if (response.data.success) {
        await initiateRazorpayPayment(response.data.order);
      } else {
        throw new Error(
          response.data.message || "Failed to create payment order",
        );
      }
    } catch (error: any) {
      console.error("Payment error:", error);
      toast.error(error.response?.data?.message || "Failed to process payment");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const requiredFields = isCompanyRegistration
      ? ["name", "email", "countryCode", "phone", "terms"]
      : [
          "name",
          "email",
          "countryCode",
          "phone",
          "course",
          "paymentAmount",
          "terms",
        ];

    for (const field of requiredFields) {
      if (!(formData as any)[field]) {
        toast.error("Please fill in all required fields");
        return;
      }
    }

    if (
      !isCompanyRegistration &&
      (isNaN(Number(formData.paymentAmount)) ||
        Number(formData.paymentAmount) <= 0)
    ) {
      toast.error("Please enter a valid payment amount");
      return;
    }

    if (!currentUser && !isCompanyRegistration) {
      setIsSubmitting(true);
      try {
        const checkRes = await api.post("/auth/check-email", {
          email: formData.email.trim().toLowerCase(),
        });
        if (checkRes.data?.exists) {
          if (checkRes.data?.isActive === false) {
            toast.error("Your account is deactivated. Please contact support.");
            return;
          }
          setAuthStep("login");
        } else {
          setAuthStep("signup");
        }
        return;
      } catch (err: any) {
        toast.error(err?.response?.data?.message || "Failed to verify account");
        return;
      } finally {
        setIsSubmitting(false);
      }
    }

    await proceedToRazorpay();
  };

  const handleInlineLoginAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authPassword) {
      toast.error("Please enter your password");
      return;
    }
    setIsAuthLoading(true);
    try {
      const result = await login(formData.email.trim().toLowerCase(), authPassword);
      if (result?.success && result?.user) {
        toast.success("Logged in! Opening payment...");
        setAuthStep("none");
        await proceedToRazorpay();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Invalid password");
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleInlineSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authPassword || authPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setIsAuthLoading(true);
    try {
      await api.post("/auth/register", {
        fullname: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.countryCode + formData.phone.trim(),
        role: authRole,
        password: authPassword,
        department: "General",
      });
      toast.success("OTP sent to your email!");
      setAuthStep("otp");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to register");
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleInlineVerifyOtpAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authOtp.trim()) {
      toast.error("Please enter the OTP");
      return;
    }
    setIsAuthLoading(true);
    try {
      const res = await api.post("/auth/verify-otp", {
        email: formData.email.trim().toLowerCase(),
        otp: authOtp.trim(),
      });
      if (res.data?.success && res.data?.token && res.data?.user) {
        setUserFromTokens(res.data.token, res.data.refreshToken, res.data.user);
        toast.success("Account verified! Opening payment...");
        setAuthStep("none");
        await proceedToRazorpay();
      } else {
        toast.error(res.data?.message || "OTP verification failed");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Invalid or expired OTP");
    } finally {
      setIsAuthLoading(false);
    }
  };

  const isFormValid = isCompanyRegistration
    ? Boolean(
        formData.name.trim() &&
        formData.email.trim() &&
        formData.countryCode.trim() &&
        formData.phone.trim() &&
        formData.terms,
      )
    : Boolean(
        formData.name.trim() &&
        formData.email.trim() &&
        formData.countryCode.trim() &&
        formData.phone.trim() &&
        formData.course.trim() &&
        formData.paymentAmount &&
        !isNaN(Number(formData.paymentAmount)) &&
        Number(formData.paymentAmount) > 0 &&
        formData.terms,
      );

  const renderPaymentTypeFieldset = (showFullOption: boolean) => {
    const fullPriceLabelAmount =
      effectivePrice !== null
        ? Number(effectivePrice)
        : price
          ? Number(price)
          : 0;

    const radioOptions: {
      value: PaymentTypeOption;
      label: string;
    }[] = [
      {
        value: "registration",
        label: "Registration Fee (₹2,000 - Incl. GST)",
      },
      ...(showFullOption
        ? [
            {
              value: "full" as const,
              label: `Full Payment (₹${fullPriceLabelAmount.toLocaleString("en-IN")} - Incl. GST)`,
            },
          ]
        : []),
      {
        value: "another",
        label: "Another Payment (Custom Amount - Incl. GST)",
      },
    ];

    return (
      <fieldset className="mt-2">
        <legend className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
          Payment Type
        </legend>
        <div className="flex flex-col gap-1.5">
          {radioOptions.map((option) => {
            const optionId = `${formInstanceId}-payment-type-${option.value}`;
            return (
              <div key={option.value} className="flex items-center gap-2">
                <input
                  id={optionId}
                  type="radio"
                  name="paymentType"
                  value={option.value}
                  checked={paymentType === option.value}
                  onChange={() => handlePaymentTypeChange(option.value)}
                  style={{ accentColor: "#4F46E5" }}
                  className="h-4 w-4 accent-indigo-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 cursor-pointer"
                />
                <label
                  htmlFor={optionId}
                  className="text-sm text-gray-900 dark:text-white cursor-pointer py-0.5 select-none"
                >
                  <span>{option.label}</span>
                </label>
              </div>
            );
          })}
        </div>

        {paymentType === "another" && (
          <div className="mt-2">
            <label
              htmlFor={`${formInstanceId}-payment-note`}
              className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Payment Purpose / Note (Optional)
            </label>
            <input
              id={`${formInstanceId}-payment-note`}
              type="text"
              name="paymentNote"
              value={formData.paymentNote}
              onChange={handleChange}
              maxLength={120}
              placeholder="e.g. 2nd Installment, Balance Fee, Certification Fee"
              className="w-full px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
            />
          </div>
        )}
      </fieldset>
    );
  };

  return createPortal(
    <div className="z-[99999] fixed inset-0 bg-black/50 flex items-center justify-center p-2 md:p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md max-h-[92vh] overflow-y-auto">
        <div className="p-4">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">
              {initialData?.isJobFair
                ? "Make Payment to book JobFair slot"
                : "Make a Payment"}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payment modal"
              className="text-red-500 hover:text-red-700"
              disabled={isSubmitting}
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          {authStep === "login" ? (
            <form onSubmit={handleInlineLoginAndPay} className="space-y-3 text-black">
              <p className="text-sm text-gray-700 dark:text-gray-200">
                Account found for <span className="font-semibold">{formData.email}</span>. Enter your password to continue payment:
              </p>
              <div className="relative">
                <input
                  type={showAuthPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 border rounded-md text-black bg-white"
                  autoFocus
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword((p) => !p)}
                  aria-label={showAuthPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                >
                  {showAuthPassword ? <FaEyeSlash size={15} /> : <FaEye size={15} />}
                </button>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthStep("none");
                    setAuthPassword("");
                  }}
                  className="py-1.5 px-3 border rounded-md text-gray-600 dark:text-gray-300 text-sm"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isAuthLoading}
                  className="py-1.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-medium"
                >
                  {isAuthLoading ? "Verifying..." : "Login & Pay"}
                </button>
              </div>
            </form>
          ) : authStep === "signup" ? (
            <form onSubmit={handleInlineSignup} className="space-y-3 text-black">
              <p className="text-sm text-gray-700 dark:text-gray-200">
                Quick setup for <span className="font-semibold">{formData.email}</span> to continue payment:
              </p>
              <div>
                <span className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                  I am a
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthRole("student")}
                    className={`py-1.5 px-3 rounded-md border text-sm font-medium ${
                      authRole === "student"
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-gray-700 border-gray-300"
                    }`}
                  >
                    Student
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthRole("teacher")}
                    className={`py-1.5 px-3 rounded-md border text-sm font-medium ${
                      authRole === "teacher"
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-white text-gray-700 border-gray-300"
                    }`}
                  >
                    Teacher
                  </button>
                </div>
              </div>
              <div className="relative">
                <input
                  type={showAuthPassword ? "text" : "password"}
                  placeholder="Create password (min 6 chars)"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 border rounded-md text-black bg-white"
                  autoFocus
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword((p) => !p)}
                  aria-label={showAuthPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500"
                >
                  {showAuthPassword ? <FaEyeSlash size={15} /> : <FaEye size={15} />}
                </button>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthStep("none");
                    setAuthPassword("");
                  }}
                  className="py-1.5 px-3 border rounded-md text-gray-600 dark:text-gray-300 text-sm"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isAuthLoading}
                  className="py-1.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-medium"
                >
                  {isAuthLoading ? "Sending OTP..." : "Send OTP & Continue"}
                </button>
              </div>
            </form>
          ) : authStep === "otp" ? (
            <form onSubmit={handleInlineVerifyOtpAndPay} className="space-y-3 text-black">
              <p className="text-sm text-gray-700 dark:text-gray-200">
                Enter the 6-digit OTP sent to <span className="font-semibold">{formData.email}</span>:
              </p>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Enter OTP"
                value={authOtp}
                onChange={(e) => setAuthOtp(e.target.value)}
                className="w-full px-3 py-2 border rounded-md text-black bg-white"
                autoFocus
                required
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAuthStep("signup")}
                  className="py-1.5 px-3 border rounded-md text-gray-600 dark:text-gray-300 text-sm"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isAuthLoading}
                  className="py-1.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-medium"
                >
                  {isAuthLoading ? "Verifying..." : "Verify & Pay"}
                </button>
              </div>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-1.5 text-black">
            <div>
              <label className="block text-sm font-medium">
                Full Name
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className="w-full px-3 py-1 border rounded-md "
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-900 dark:text-white">
                Email
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className="w-full px-3 py-1 border rounded-md dark:bg-gray-700 dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-900 dark:text-white">
                Phone Number
              </label>
              <div className="flex rounded-md shadow-sm">
                <select
                  name="countryCode"
                  value={formData.countryCode}
                  onChange={handleChange}
                  className="flex-shrink-0 bg-gray-100 dark:bg-gray-700 text-black dark:text-white rounded-l-md border border-r-0 border-gray-300 focus:ring-indigo-500 focus:border-indigo-500 h-10 px-2"
                >
                  {countryCodes.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.code} - {country.name}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={handlePhoneChange}
                  pattern="[0-9]{10}"
                  inputMode="numeric"
                  maxLength={15}
                  className="flex-1 min-w-0 block w-full px-3 py-1 rounded-r-md border border-l-0 dark:bg-gray-700 dark:text-white"
                  required
                />
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                Full number: {formData.countryCode} {formData.phone}
              </p>
            </div>

            {courseName ? (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-900 dark:text-white">
                    Program Name
                  </label>
                  <input
                    type="text"
                    name="course"
                    value={formData.course}
                    readOnly
                    className="w-full px-3 py-1 border rounded-md bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white cursor-not-allowed"
                  />
                </div>

                {!isCompanyRegistration && renderPaymentTypeFieldset(true)}
              </>
            ) : (
              <div className="relative" ref={dropdownRef}>
                <label className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                  Program Name
                </label>
                <div className="relative">
                  <input
                    type="text"
                    name="course"
                    value={courseSearch}
                    onChange={handleCourseInputChange}
                    onFocus={() => setIsDropdownOpen(true)}
                    placeholder="Search or select a program..."
                    autoComplete="off"
                    className="w-full px-3 py-1 pl-9 pr-14 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm transition-all"
                    required
                  />
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
                    <FaSearch size={13} />
                  </div>
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                    {courseSearch && (
                      <button
                        type="button"
                        onClick={handleClearCourse}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-0.5"
                        title="Clear selection"
                      >
                        <FaTimes size={11} />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Toggle program options"
                      onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                      className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-0.5"
                    >
                      <FaChevronDown
                        size={10}
                        className={`transition-transform duration-200 ${
                          isDropdownOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Dropdown Menu */}
                {isDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-2xl max-h-56 overflow-y-auto z-[100000] py-1 text-sm divide-y divide-gray-100 dark:divide-gray-700/50">
                    {isLoadingCourses ? (
                      <div className="p-4 text-center text-gray-500 dark:text-gray-400 text-xs">
                        Loading programs...
                      </div>
                    ) : filteredCourses.length > 0 ? (
                      filteredCourses.map((c: any) => {
                        const itemPrice = c.price ?? c.originalPrice ?? 0;
                        const isSelected = formData.course === c.title;
                        return (
                          <div
                            key={c._id || c.title}
                            onClick={() => handleSelectCourse(c)}
                            className={`px-3 py-2.5 flex items-center justify-between cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors ${
                              isSelected
                                ? "bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-semibold"
                                : "text-gray-800 dark:text-gray-200"
                            }`}
                          >
                            <span className="truncate pr-2 font-medium text-xs sm:text-sm">
                              {c.title}
                            </span>
                            <span className="shrink-0 text-xs px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 font-bold">
                              {itemPrice > 0
                                ? `₹${Number(itemPrice).toLocaleString()}`
                                : "Free"}
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-3 text-center text-gray-500 dark:text-gray-400 text-xs">
                        No courses found matching &quot;{courseSearch}&quot;
                      </div>
                    )}
                  </div>
                )}

                {/* Payment Type selector: show Full Payment option once a paid course is selected */}
                {!isCompanyRegistration &&
                  renderPaymentTypeFieldset(
                    effectivePrice !== null && effectivePrice > 0,
                  )}
              </div>
            )}

            <div>
              <label
                htmlFor={`${formInstanceId}-payment-amount`}
                className="block text-sm font-medium text-gray-900 dark:text-white mb-1"
              >
                Amount to Pay (₹)
              </label>
              <input
                ref={paymentAmountInputRef}
                id={`${formInstanceId}-payment-amount`}
                type="number"
                name="paymentAmount"
                inputMode="decimal"
                value={formData.paymentAmount}
                onChange={handleChange}
                min="1"
                step="0.01"
                placeholder={
                  paymentType === "another"
                    ? "Enter custom payment amount (₹)"
                    : undefined
                }
                aria-describedby={
                  paymentType === "another"
                    ? `${formInstanceId}-payment-amount-hint`
                    : undefined
                }
                className="w-full px-3 py-1 border rounded-md dark:bg-gray-700 dark:text-white"
                required
              />
              {paymentType === "another" && (
                <p
                  id={`${formInstanceId}-payment-amount-hint`}
                  className="text-xs text-indigo-600 dark:text-indigo-400 mt-1"
                >
                  Enter the custom amount you wish to pay (minimum ₹1).
                </p>
              )}
              {(courseName ||
                (effectivePrice !== null && effectivePrice > 0) ||
                paymentType === "another") && (
                <div className="mt-2 text-xs text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-900 p-2 rounded">
                  {paymentType === "registration" ? (
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span>Registration Fee:</span>
                        <span>₹2,000</span>
                      </div>
                      <div className="flex justify-between text-gray-500 dark:text-gray-400">
                        <span>GST (18%):</span>
                        <span>Included in price</span>
                      </div>
                      <div className="flex justify-between font-semibold border-t pt-1">
                        <span>Total:</span>
                        <span>₹2,000</span>
                      </div>
                    </div>
                  ) : paymentType === "another" ? (
                    <div className="space-y-1">
                      <div className="flex justify-between gap-2">
                        <span>Payment Type:</span>
                        <span className="font-medium text-right truncate">
                          {formData.paymentNote.trim() || "Another Payment"}
                        </span>
                      </div>
                      {displayBasePrice > 0 && (
                        <div className="flex justify-between text-gray-500 dark:text-gray-400">
                          <span>Course Price:</span>
                          <span>
                            ₹{displayBasePrice.toLocaleString("en-IN")}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-gray-500 dark:text-gray-400">
                        <span>GST (18%):</span>
                        <span>Included in price</span>
                      </div>
                      <div className="flex justify-between font-semibold border-t pt-1">
                        <span>Total Payable:</span>
                        <span>
                          ₹
                          {Number(formData.paymentAmount || 0).toLocaleString(
                            "en-IN",
                          )}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex justify-between">
                        <span>Course Price:</span>
                        <span>
                          ₹
                          {(discountApplied && matchedSnapshot
                            ? Number(matchedSnapshot.originalCoursePrice)
                            : effectivePrice
                              ? Number(effectivePrice)
                              : 0
                          ).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="flex justify-between text-gray-500 dark:text-gray-400">
                        <span>GST (18%):</span>
                        <span>Included in price</span>
                      </div>
                      {discountApplied && hasAvailableDiscount ? (
                        <div className="flex justify-between text-green-600">
                          <span>Discount ({displayDiscountPercent}%):</span>
                          <span>
                            -₹{computedUserDiscountAmount.toLocaleString("en-IN")}
                          </span>
                        </div>
                      ) : null}
                      <div className="flex justify-between font-semibold border-t pt-1">
                        <span>Total:</span>
                        <span>
                          ₹
                          {Number(formData.paymentAmount || 0).toLocaleString(
                            "en-IN",
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center space-x-2">
              <input
                id={`${formInstanceId}-terms`}
                type="checkbox"
                name="terms"
                checked={formData.terms}
                onChange={handleChange}
                style={{ accentColor: "#4F46E5" }}
                className="rounded border-gray-300 dark:border-gray-600 accent-indigo-600"
                required
              />
              <label
                htmlFor={`${formInstanceId}-terms`}
                className="text-sm text-gray-900 dark:text-white"
              >
                I accept the payment{" "}
                <Link
                  href="/payment-terms-and-conditions"
                  className="text-blue-600 hover:underline"
                >
                  T&amp;C
                </Link>
              </label>
            </div>

            {paymentType === "full" && hasAvailableDiscount ? (
              <div className="text-center">
                {!discountApplied ? (
                  <button
                    type="button"
                    onClick={() => setDiscountApplied(true)}
                    className="px-3 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700"
                  >
                    {matchedSnapshot
                      ? `Apply Offered Price (₹${Number(
                          matchedSnapshot.offeredPrice,
                        ).toLocaleString("en-IN")} • ${displayDiscountPercent}% OFF)`
                      : `Apply Discount (${displayDiscountPercent}%)`}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDiscountApplied(false)}
                    className="px-3 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700"
                  >
                    Remove Discount
                  </button>
                )}
              </div>
            ) : null}

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="py-1 px-3 border border-red-300 rounded-md text-red-600 hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isFormValid || isSubmitting || !isRazorpayLoaded}
                className={`py-1 px-3 border border-transparent rounded-md text-white font-medium transition-colors ${
                  !isFormValid || isSubmitting || !isRazorpayLoaded
                    ? "bg-gray-400 dark:bg-gray-600 cursor-not-allowed text-gray-200"
                    : "bg-indigo-600 hover:bg-indigo-700 cursor-pointer"
                }`}
              >
                {isSubmitting
                  ? "Processing..."
                  : !isCompanyRegistration &&
                      Number(formData.paymentAmount) > 0
                    ? `Pay ₹${Number(formData.paymentAmount).toLocaleString("en-IN")}`
                    : "Continue to Payment"}
              </button>
            </div>
          </form>
          )}
        </div>
      </div>
    </div>,
    document.body!,
  );
}
