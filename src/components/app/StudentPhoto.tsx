import { useRef, useState } from "react";
import { Camera, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { saveStudentOnServer, type StudentRec } from "@/lib/student-store";

/** Demo photo is resized before saving with the student; the school API will supply a private media URL. */
export function StudentPhoto({ student, editable }: { student: StudentRec; editable: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const photo = student.photo?.dataUrl || student.photo?.url;
  const changePhoto = async (file?: File) => {
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      toast.error("Choose a JPG, PNG or WebP photo up to 5 MB");
      return;
    }
    setBusy(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 640 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Unable to prepare photo");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/webp", 0.85);
      const err = await saveStudentOnServer(
        {
          ...student,
          photo: { name: file.name.slice(0, 120), size: file.size, type: file.type, dataUrl },
        },
        "update",
      );
      if (err) return void toast.error(err);
      setFailed(false);
      toast.success("Student photo updated");
    } catch {
      toast.error("This photo could not be opened. Choose another image.");
    } finally {
      URL.revokeObjectURL(objectUrl);
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="relative shrink-0">
      <div className="flex size-28 flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-brand bg-primary-foreground/10">
        {photo && !failed ? (
          <img
            src={photo}
            alt={`${student.id} — ${student.firstName} ${student.lastName}`}
            className="h-full w-full object-cover"
            onError={() => setFailed(true)}
          />
        ) : (
          <>
            <UserRound className="size-12 text-primary-foreground/50" />
            <span className="mt-2 px-2 text-center text-[10px] leading-tight text-primary-foreground/70">
              No photo
            </span>
          </>
        )}
      </div>
      {editable && (
        <>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Student photo"
            className="hidden"
            onChange={(e) => void changePhoto(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            disabled={busy}
            aria-label={busy ? "Saving photo" : "Change student photo"}
            title="Change student photo"
            onClick={() => input.current?.click()}
            className="absolute -right-2 -bottom-2 size-11 rounded-full border-4 border-primary bg-brand text-brand-foreground hover:bg-brand/90 print:hidden"
          >
            <Camera />
          </Button>
        </>
      )}
    </div>
  );
}
