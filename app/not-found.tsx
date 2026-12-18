"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FaArrowLeft,
  FaHome,
  FaGraduationCap,
  FaBookOpen,
  FaArrowRight,
} from "react-icons/fa";
import api from "./utils/api";

function pickRandom<T>(items: T[], count: number): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

export default function NotFound() {
  const router = useRouter();
  const [courses, setCourses] = useState<any[]>([]);
  const [blogs, setBlogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const loadSuggestions = async () => {
      try {
        const [courseRes, blogRes] = await Promise.allSettled([
          api.get("/courses", {
            params: {
              limit: 12,
              isPublished: "true",
              status: "published",
              fields: "_id,title,slug,category,price,isFree",
            },
          }),
          api.get("/blogs", {
            params: {
              limit: 12,
              status: "published",
            },
          }),
        ]);

        if (!mounted) return;

        if (courseRes.status === "fulfilled") {
          const list =
            courseRes.value?.data?.data ||
            courseRes.value?.data?.courses ||
            courseRes.value?.data ||
            [];
          setCourses(pickRandom(Array.isArray(list) ? list : [], 3));
        }

        if (blogRes.status === "fulfilled") {
          const list =
            blogRes.value?.data?.data ||
            blogRes.value?.data?.blogs ||
            blogRes.value?.data ||
            [];
          setBlogs(pickRandom(Array.isArray(list) ? list : [], 3));
        }
      } catch {
        // Ignore suggestion fetch errors on 404 page
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadSuggestions();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <section className="min-h-[80vh] px-4 py-16 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 dark:from-slate-950 dark:via-indigo-950 dark:to-slate-950 text-white">
      <div className="max-w-3xl mx-auto text-center">
        <h1 className="text-8xl sm:text-9xl font-black tracking-tighter mb-2 bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-purple-400 to-emerald-400 animate-pulse">
          404
        </h1>
        <h2 className="text-3xl sm:text-4xl font-bold mb-4">
          Page Not Found
        </h2>
        <p className="text-white/70 text-base sm:text-lg mb-8 max-w-lg mx-auto leading-relaxed">
          Looks like you wandered into uncharted territory. The page you&apos;re
          looking for doesn&apos;t exist or has been moved.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur border border-white/20 text-white font-semibold transition-all duration-300 hover:-translate-y-0.5"
          >
            <FaArrowLeft />
            Go Back
          </button>

          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold shadow-lg shadow-blue-900/30 transition-all duration-300 hover:-translate-y-0.5"
          >
            <FaHome />
            Home Page
          </Link>

          <Link
            href="/courses"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-900/30 transition-all duration-300 hover:-translate-y-0.5"
          >
            <FaGraduationCap />
            All Courses
          </Link>
        </div>
      </div>

      {/* Random Courses & Blogs Suggestions */}
      {!loading && (courses.length > 0 || blogs.length > 0) && (
        <div className="max-w-6xl mx-auto mt-14 space-y-10">
          {courses.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <FaGraduationCap className="text-emerald-400" />
                  Explore Popular Courses
                </h3>
                <Link
                  href="/courses"
                  className="text-sm text-blue-300 hover:text-white inline-flex items-center gap-1"
                >
                  All Courses <FaArrowRight size={12} />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {courses.map((course: any) => (
                  <Link
                    key={course._id}
                    href={`/course/${course.slug || course._id}`}
                    className="group p-5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-blue-400/50 transition-all flex flex-col justify-between"
                  >
                    <div>
                      {course.category && (
                        <span className="inline-block text-[11px] uppercase tracking-wider font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 mb-2">
                          {course.category}
                        </span>
                      )}
                      <h4 className="font-bold text-base text-white group-hover:text-blue-300 transition-colors line-clamp-2">
                        {course.title}
                      </h4>
                    </div>
                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-sm">
                      <span className="font-semibold text-emerald-300">
                        {course.isFree || !course.price
                          ? "Free"
                          : `₹${Number(course.price).toLocaleString("en-IN")}`}
                      </span>
                      <span className="text-xs text-white/70 group-hover:text-white inline-flex items-center gap-1">
                        View Course <FaArrowRight size={10} />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {blogs.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <FaBookOpen className="text-purple-400" />
                  Recommended Blogs
                </h3>
                <Link
                  href="/blogs"
                  className="text-sm text-purple-300 hover:text-white inline-flex items-center gap-1"
                >
                  All Blogs <FaArrowRight size={12} />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {blogs.map((blog: any) => (
                  <Link
                    key={blog._id}
                    href={`/blogs/${blog.slug || blog._id}`}
                    className="group p-5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-purple-400/50 transition-all flex flex-col justify-between"
                  >
                    <div>
                      {blog.category && (
                        <span className="inline-block text-[11px] uppercase tracking-wider font-semibold px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 mb-2">
                          {blog.category}
                        </span>
                      )}
                      <h4 className="font-bold text-base text-white group-hover:text-purple-300 transition-colors line-clamp-2">
                        {blog.title}
                      </h4>
                    </div>
                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-white/70 group-hover:text-white">
                      <span>Read Article</span>
                      <FaArrowRight size={10} />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
