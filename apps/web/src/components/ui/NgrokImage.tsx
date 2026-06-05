import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

interface NgrokImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  fallback?: string;
  imageClassName?: string;
}

export function NgrokImage({ src, alt, className, imageClassName, fallback, ...props }: NgrokImageProps) {
  const [imgSrc, setImgSrc] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    if (!src) {
      setLoading(false);
      return;
    }

    // If it's not an HTTP/HTTPS url (e.g., data URI, relative asset), load directly
    if (!src.startsWith("http://") && !src.startsWith("https://")) {
      setImgSrc(src);
      setLoading(false);
      return;
    }

    let objectUrl = "";
    let isMounted = true;

    async function fetchImage() {
      try {
        setLoading(true);
        setError(false);

        // Fetch image as blob using our custom Axios client which sends the bypass header
        const response = await api.get(src!, { responseType: "blob" });
        
        if (isMounted) {
          objectUrl = URL.createObjectURL(response.data);
          setImgSrc(objectUrl);
          setLoading(false);
        }
      } catch (err) {
        console.error("Failed to load image via ngrok bypass:", err);
        if (isMounted) {
          setError(true);
          setLoading(false);
          // Fallback to direct src if blob fetch fails
          setImgSrc(src!);
        }
      }
    }

    fetchImage();

    return () => {
      isMounted = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [src]);

  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted animate-pulse">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      )}
      <img
        src={imgSrc || fallback}
        alt={alt}
        className={cn(
          "h-full w-full object-cover transition-opacity duration-300",
          loading ? "opacity-0" : "opacity-100",
          imageClassName
        )}
        {...props}
      />
    </div>
  );
}

export default NgrokImage;
