import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export type AuthMode = "none" | "bearer" | "basic"

export function AuthPanel({
  authMode,
  bearerToken,
  basicUser,
  basicPass,
  onChange,
}: {
  authMode: AuthMode
  bearerToken: string
  basicUser: string
  basicPass: string
  onChange: (patch: {
    authMode?: AuthMode
    bearerToken?: string
    basicUser?: string
    basicPass?: string
    dirty: true
  }) => void
}) {
  return (
    <div className="space-y-4 p-4">
      <div className="space-y-1.5">
        <label className="text-[11px] font-medium text-muted-foreground">
          Authentication Type
        </label>
        <Select
          value={authMode}
          onValueChange={(v) => {
            if (v) {
              onChange({ authMode: v as AuthMode, dirty: true })
            }
          }}
        >
          <SelectTrigger className="h-8 w-52 bg-card text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No Auth</SelectItem>
            <SelectItem value="bearer">Bearer Token</SelectItem>
            <SelectItem value="basic">Basic Auth</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {authMode === "bearer" && (
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-muted-foreground">
            Token
          </label>
          <Input
            type="password"
            value={bearerToken}
            onChange={(e) =>
              onChange({ bearerToken: e.target.value, dirty: true })
            }
            placeholder="Paste Bearer token (supports {{token}})"
            className="h-8 bg-card font-mono text-xs"
          />
          <p className="text-[11px] text-muted-foreground">
            Sends{" "}
            <code className="text-foreground/80">
              Authorization: Bearer &lt;token&gt;
            </code>{" "}
            header automatically.
          </p>
        </div>
      )}

      {authMode === "basic" && (
        <div className="grid max-w-md gap-3">
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-muted-foreground">
              Username
            </label>
            <Input
              value={basicUser}
              onChange={(e) =>
                onChange({ basicUser: e.target.value, dirty: true })
              }
              placeholder="Username"
              className="h-8 bg-card font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-muted-foreground">
              Password
            </label>
            <Input
              type="password"
              value={basicPass}
              onChange={(e) =>
                onChange({ basicPass: e.target.value, dirty: true })
              }
              placeholder="Password"
              className="h-8 bg-card font-mono text-xs"
            />
          </div>
        </div>
      )}
    </div>
  )
}
