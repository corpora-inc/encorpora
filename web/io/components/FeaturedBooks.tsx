"use client";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import booksData from "@/data/books.json";
import Link from "next/link";
import { withBasePath } from "@/lib/basePath";
import { bookCatalog, categoryLabel } from "@/lib/bookCatalog";

interface Book {
  id: string;
  title: string;
  description: string;
  amazonUrl: string;
  coverImage: string;
  featured: boolean;
}

const FeaturedBooks = () => {
  const books = (booksData as Book[]).filter((b) => b.featured);
  const book = books[0];

  if (!book) return null;

  // A series is shown here once one of its books can be opened on the web.
  const series = bookCatalog.series.filter((s) =>
    s.books.some((b) => b.hasPreview),
  );

  return (
    <section
      id="books"
      className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-white relative overflow-hidden scroll-mt-24"
    >
      <div className="max-w-5xl mx-auto relative z-10">
        <motion.div
          className="flex flex-col md:flex-row items-center gap-10 md:gap-16"
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        >
          {/* Cover image */}
          <div className="flex-shrink-0 w-64 sm:w-72 md:w-80">
            <div className="relative">
              <div className="absolute inset-0 bg-gray-200 rounded-lg transform rotate-2 scale-[1.02]" />
              <img
                src={withBasePath(book.coverImage)}
                alt={book.title}
                className="relative rounded-lg shadow-xl w-full h-auto"
              />
            </div>
          </div>

          {/* Book details */}
          <div className="flex flex-col items-center md:items-start text-center md:text-left">
            <span className="text-sm font-medium text-gray-500 uppercase tracking-widest mb-3">
              Featured Book
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight mb-4 leading-tight">
              {book.title}
            </h2>
            <p className="text-gray-600 text-lg leading-relaxed mb-8 max-w-lg">
              {book.description}
            </p>
            <a
              href={book.amazonUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button
                size="lg"
                className="bg-black hover:bg-gray-800 text-white font-medium rounded-lg px-8"
              >
                Buy on Amazon <span className="ml-2">&rarr;</span>
              </Button>
            </a>
          </div>
        </motion.div>

        {/* The narration series, as the books page lists them. */}
        <div className="mt-20 text-center">
          <h3 className="text-2xl sm:text-3xl font-bold mb-3 tracking-tight">
            Narration Series
          </h3>
          <p className="text-gray-600 max-w-xl mx-auto text-base mb-10">
            Short books to read on the web or listen to in Corpán&apos;s
            readers.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {series.map((s) => (
            <Link
              key={s.slug}
              href={withBasePath(`/books/${s.slug}/`)}
              prefetch={false}
              className="group block bg-white border border-gray-100 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow duration-300"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs uppercase tracking-wider font-medium text-gray-500">
                  {categoryLabel(s.category)}
                </span>
                <span className="text-xs text-gray-500">
                  {s.bookCount} {s.bookCount === 1 ? "book" : "books"}
                </span>
              </div>
              <h4 className="text-xl font-bold text-gray-900 mb-3">
                {s.title}
              </h4>
              <p className="text-gray-600 text-sm leading-relaxed">
                {s.books
                  .slice(0, 3)
                  .map((b) => b.title)
                  .join(" · ")}
                {s.books.length > 3 ? " · …" : ""}
              </p>
            </Link>
          ))}
        </div>
        <p className="mt-10 text-center">
          <Link
            href={withBasePath("/books/")}
            className="inline-block py-3 text-sm font-semibold text-gray-500 hover:text-black transition"
          >
            All books <span className="ml-2">&rarr;</span>
          </Link>
        </p>
      </div>
    </section>
  );
};

export default FeaturedBooks;
