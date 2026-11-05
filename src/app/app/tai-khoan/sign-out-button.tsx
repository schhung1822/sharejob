"use client";

import { signOut } from "next-auth/react";
import { Logout01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";

export function SignOutButton() {
  return (
    <Button variant="outline" size="lg" className="w-full" onClick={() => signOut({ callbackUrl: "/" })}>
      <Icon icon={Logout01Icon} /> Đăng xuất
    </Button>
  );
}
