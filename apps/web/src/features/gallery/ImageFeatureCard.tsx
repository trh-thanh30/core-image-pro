import type { KeyboardEvent, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { NgrokImage } from "@/components/ui/NgrokImage";

interface ImageFeatureCardProps {
  imageUrl: string;
  title: string;
  alt?: string;
  eyebrow?: ReactNode;
  topRight?: ReactNode;
  bottomRight?: ReactNode;
  action?: ReactNode;
  description?: ReactNode;
  content?: ReactNode;
  footer?: ReactNode;
  accentClassName?: string;
  className?: string;
  onClick?: () => void;
}

export function ImageFeatureCard({
  imageUrl,
  title,
  alt,
  eyebrow,
  topRight,
  bottomRight,
  action,
  description,
  content,
  footer,
  accentClassName = "hover:border-foreground/20",
  className,
  onClick,
}: ImageFeatureCardProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!onClick) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onClick();
    }
  }

  return (
    <Card
      className={cn(
        "group relative overflow-hidden pt-0 transition-all duration-300",
        onClick && "cursor-pointer hover:-translate-y-0.5 hover:shadow-lg",
        accentClassName,
        className
      )}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-muted">
        <div className="absolute inset-0 z-20 bg-gradient-to-t from-black/70 via-black/15 to-black/20 opacity-85 transition-opacity group-hover:opacity-70" />
        <NgrokImage
          src={imageUrl}
          alt={alt ?? title}
          loading="lazy"
          className="relative z-10 h-full w-full object-cover"
          imageClassName="transition-transform duration-500 group-hover:scale-105"
        />
        {eyebrow && (
          <Badge
            variant="secondary"
            className="absolute left-3 top-3 z-30 border-white/15 bg-black/55 text-white shadow-sm backdrop-blur-sm"
          >
            {eyebrow}
          </Badge>
        )}
        {topRight && <div className="absolute right-3 top-3 z-30">{topRight}</div>}
        {bottomRight && <div className="absolute bottom-3 right-3 z-30">{bottomRight}</div>}
      </div>

      <CardHeader className="gap-2">
        {action && <CardAction>{action}</CardAction>}
        <CardTitle
          className={cn("truncate text-base leading-5", action && "max-w-[calc(100%-2.5rem)]")}
          title={title}
        >
          {title}
        </CardTitle>
        {description && <CardDescription className="text-sm">{description}</CardDescription>}
      </CardHeader>

      {(content || footer) && (
        <CardFooter className="mt-auto flex-col items-stretch gap-3">
          {content}
          {footer}
        </CardFooter>
      )}
    </Card>
  );
}

export default ImageFeatureCard;
