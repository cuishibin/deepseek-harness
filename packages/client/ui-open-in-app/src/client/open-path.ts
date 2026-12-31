/**
 * Host desktop availability and open/reveal actions over the desktopFiles Remote.
 * The desktop answer is read once per page; a failed read renders no control.
 */
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { RemoteResult, DesktopFileOpenRequest, NativeFileApplication } from '@deepseek-ai/dsh-api-remotes/client'
import type { OpenInAppOutcome, OpenInAppPathFailure } from './outcome.ts'

type Applications = readonly NativeFileApplication[]

/** What a path gesture asks of the Host desktop: the default application, or the file manager showing the file. */
export type OpenInAppPathAction = 'open' | 'reveal'

/** The slice of the Client Remote the path actions call. */
export interface OpenInAppPathRemote {
  readonly desktopFiles: {
    /** Whether the Host can hand a workspace path to a native desktop. */
    canOpen(): Promise<RemoteResult<boolean>>
    /** Current registered file handlers and their default selection. */
    applications(
      request: { path: string }, signal?: AbortSignal,
    ): Promise<RemoteResult<readonly NativeFileApplication[]>>
    /** Open one Host path in its default application, or reveal it in the file manager. */
    open(request: DesktopFileOpenRequest, signal?: AbortSignal): Promise<RemoteResult<unknown>>
  }
}

/**
 * Page-lifetime desktop availability and the open/reveal carrier shared by every path control.
 */
export class OpenInAppPathController {
  /** Whether the Host desktop can open paths; null until the Host answered, false also after a failed read. */
  readonly desktop: SnapshotStore<boolean | null> = createSnapshotStore<boolean | null>(null)
  private loading: Promise<void> | undefined

  /**
   * @param remote - the desktop Files Remote namespace answering availability and running gestures.
   */
  constructor(private readonly remote: OpenInAppPathRemote) {}

  /**
   * Read desktop availability once per controller life; concurrent calls share the read.
   * @returns after availability is published.
   */
  load(): Promise<void> {
    this.loading ??= this.run()
    return this.loading
  }

  /**
   * Open one Host path in its default application, or reveal it in the file manager.
   * @param path - absolute path on the Host, as the file's metadata reports it.
   * @param action - default application open, or file-manager reveal.
   * @param application - registered application path for an explicit open.
   * @returns the acknowledged open or reveal, or the named failure to announce.
   */
  async openPath(path: string, action: OpenInAppPathAction, application?: string): Promise<OpenInAppOutcome> {
    const request: DesktopFileOpenRequest = action === 'reveal' ? { path, action } : { path, ...(application === undefined ? {} : { application }) }
    let ok = false
    try {
      ok = (await this.remote.desktopFiles.open(request)).ok
    } catch (_hostUnreachable) {
      // Swallows carrier rejections: a Host that cannot be reached failed the
      // gesture like a Host that refused it, and the control announces that.
    }
    if (ok) return { kind: action === 'reveal' ? 'revealed' : 'opened' }
    const failure: OpenInAppPathFailure = action === 'open' ? 'openError' : 'revealError'
    return { kind: 'failed', failure }
  }

  /**
   * Query the file's current OS associations.
   * Failures remain distinct from an empty handler list.
   * @param path - file path reported by the Host.
   * @param signal - lifetime of the requesting control.
   * @returns application metadata, or null when the query fails.
   */
  async applications(path: string, signal: AbortSignal): Promise<Applications | null> {
    let result: RemoteResult<Applications>
    try {
      result = await this.remote.desktopFiles.applications({ path }, signal)
    } catch (_error) {
      // The control reports query failure and keeps file reveal available.
      return null
    }
    return result.ok ? result.value : null
  }

  private async run(): Promise<void> {
    let result: RemoteResult<boolean> | undefined
    try {
      result = await this.remote.desktopFiles.canOpen()
    } catch (_hostUnreachable) {
      // Swallows carrier rejections: an unreachable Host reads as no desktop,
      // so the preview shows no path control rather than a broken one.
    }
    this.desktop.set(result?.ok === true && result.value)
  }
}
