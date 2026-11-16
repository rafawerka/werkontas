import { appIcon } from "@/lib/icon-image";

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = (await params).size === "192" ? 192 : 512;
  return appIcon(size);
}
