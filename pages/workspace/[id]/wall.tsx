import type { pageWithLayout } from "@/layoutTypes";
import type { GetServerSideProps } from "next";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import { useRecoilValue } from "recoil";
import axios from "axios";
import moment from "moment";
import toast, { Toaster } from "react-hot-toast";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import EmojiPicker, { EmojiStyle, Theme } from "emoji-picker-react";
import { Dialog, Popover, Transition } from "@headlessui/react";
import { IconPhoto, IconMoodSmile, IconX, IconTrash, IconMessageCircle, IconMoodPlus, IconLoader2 } from "@tabler/icons-react";
import Workspace from "@/layouts/workspace";
import { loginState } from "@/state";
import { themeState } from "@/state/theme";
import { withPermissionCheckSsr } from "@/utils/permissionsManager";
import prisma from "@/utils/database";
import { listPosts, type WallPostView, type WallReaction } from "@/lib/wall/feed";

/**
 * The wall: a shared feed for the whole workspace. Rewritten for Crewbase.
 * Posts load 20 at a time, photos load from their own link, and everything you
 * can do here (post, add photos, react, delete) follows your roles' permissions.
 */

type Props = {
  initial: { posts: WallPostView[]; nextBefore: number | null };
  can: { post: boolean; photos: boolean; react: boolean; deleteAny: boolean };
  viewerId: string;
};

export const getServerSideProps: GetServerSideProps = withPermissionCheckSsr(async ({ query, req }) => {
  const workspaceId = parseInt(query.id as string);
  const viewer = BigInt(req.session.userid as any);
  const [initial, me] = await Promise.all([
    listPosts(workspaceId, viewer),
    prisma.user.findUnique({
      where: { userid: viewer },
      select: {
        roles: { where: { workspaceGroupId: workspaceId }, select: { permissions: true } },
        workspaceMemberships: { where: { workspaceGroupId: workspaceId }, select: { isAdmin: true } },
      },
    }),
  ]);
  const perms = new Set((me?.roles || []).flatMap((r) => r.permissions));
  const admin = !!me?.workspaceMemberships[0]?.isAdmin;
  const has = (p: string) => admin || perms.has(p);
  return {
    props: {
      initial,
      can: { post: has("post_on_wall"), photos: has("add_wall_photos"), react: has("react_wall"), deleteAny: has("delete_wall_posts") },
      viewerId: String(viewer),
    } satisfies Props,
  };
});

const PROMPTS = [
  "What should the team know?",
  "Share an update with everyone…",
  "Shout out someone who helped today",
  "Post a reminder for an upcoming event…",
  "What did the team nail this week?",
];
const QUICK = ["👍", "❤️", "😂", "🎉", "🔥", "👀"];
const MAX = 4000;

/** Shrink a photo in the browser before sending it, so uploads are quick. GIFs are sent as they are. */
async function shrinkPhoto(file: File): Promise<string> {
  const asDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("That photo couldn't be read"));
      r.readAsDataURL(blob);
    });
  if (file.type === "image/gif") return asDataUrl(file);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/webp", 0.85));
  return asDataUrl(blob);
}

function Avatar({ author, size = 40 }: { author: { username: string | null; picture: string | null }; size?: number }) {
  const initial = (author.username || "?").slice(0, 1).toUpperCase();
  return author.picture ? (
    <img src={author.picture} alt="" className="shrink-0 rounded-full bg-zinc-200 object-cover dark:bg-zinc-700" style={{ width: size, height: size }} />
  ) : (
    <span className="flex shrink-0 items-center justify-center rounded-full bg-crew-100 font-semibold text-crew-800" style={{ width: size, height: size }}>
      {initial}
    </span>
  );
}

const errorText = (e: any, fallback: string) => e?.response?.data?.error || fallback;

const Wall: pageWithLayout<Props> = ({ initial, can, viewerId }) => {
  const router = useRouter();
  const id = router.query.id as string;
  const login = useRecoilValue(loginState);
  const theme = useRecoilValue(themeState);

  const [posts, setPosts] = useState<WallPostView[]>(initial.posts);
  const [nextBefore, setNextBefore] = useState<number | null>(initial.nextBefore);
  const [loadingMore, setLoadingMore] = useState(false);

  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [prompt, setPrompt] = useState(PROMPTS[0]);
  const fileRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  const [confirmDelete, setConfirmDelete] = useState<WallPostView | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);

  useEffect(() => setPrompt(PROMPTS[Math.floor(Math.random() * PROMPTS.length)]), []);
  // Grow the text box with what's typed
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [text]);

  const pickerTheme = theme === "dark" ? Theme.DARK : Theme.LIGHT;

  const addPhoto = async (file?: File | null) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return toast.error("Photos can be JPEG, PNG, WebP or GIF");
    if (file.size > 20 * 1024 * 1024) return toast.error("That photo is too big");
    try {
      const data = await shrinkPhoto(file);
      if (data.length > 11 * 1024 * 1024) return toast.error("That photo is too big, even after shrinking it");
      setPhoto(data);
    } catch {
      toast.error("That photo couldn't be read");
    }
  };

  const submit = async () => {
    if (posting || (!text.trim() && !photo)) return;
    setPosting(true);
    try {
      const r = await axios.post(`/api/workspace/${id}/wall/post`, { content: text, image: photo || undefined });
      setPosts((p) => [r.data.post, ...p]);
      setText("");
      setPhoto(null);
      setPrompt(PROMPTS[Math.floor(Math.random() * PROMPTS.length)]);
    } catch (e) {
      toast.error(errorText(e, "Your post didn't go through"));
    } finally {
      setPosting(false);
    }
  };

  const loadMore = async () => {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await axios.get(`/api/workspace/${id}/wall/posts`, { params: { before: nextBefore } });
      setPosts((p) => [...p, ...r.data.posts.filter((n: WallPostView) => !p.some((o) => o.id === n.id))]);
      setNextBefore(r.data.nextBefore);
    } catch (e) {
      toast.error(errorText(e, "Couldn't load older posts"));
    } finally {
      setLoadingMore(false);
    }
  };

  const react = async (post: WallPostView, emoji: string) => {
    try {
      const r = await axios.post(`/api/workspace/${id}/wall/${post.id}/reaction`, { emoji });
      setPosts((all) => all.map((p) => (p.id === post.id ? { ...p, reactions: r.data.reactions as WallReaction[] } : p)));
    } catch (e) {
      toast.error(errorText(e, "That reaction didn't work"));
    }
  };

  const remove = async () => {
    const post = confirmDelete;
    if (!post) return;
    setConfirmDelete(null);
    try {
      await axios.delete(`/api/workspace/${id}/wall/${post.id}/delete`);
      setPosts((all) => all.filter((p) => p.id !== post.id));
      toast.success("Post deleted");
    } catch (e) {
      toast.error(errorText(e, "Couldn't delete that post"));
    }
  };

  const remaining = MAX - text.length;
  const me = useMemo(() => ({ username: login?.displayname || login?.username || null, picture: login?.thumbnail || null }), [login]);

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-6 sm:px-6">
      <Toaster position="bottom-center" />
      <h1 className="text-3xl font-extrabold text-zinc-950 dark:text-white">Wall</h1>
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Updates, shout-outs and reminders for the whole workspace.</p>

      {/* Composer */}
      {can.post && (
        <div
          className="mt-6 rounded-[22px] bg-white p-4 shadow-sm ring-1 ring-zinc-900/5 dark:bg-zinc-800 dark:ring-white/[0.06]"
          onDragOver={(e) => can.photos && e.preventDefault()}
          onDrop={(e) => {
            if (!can.photos) return;
            e.preventDefault();
            addPhoto(e.dataTransfer.files?.[0]);
          }}
        >
          <div className="flex gap-3">
            <Avatar author={me} />
            <div className="min-w-0 flex-1">
              <label htmlFor="wall-text" className="sr-only">New post</label>
              <textarea
                id="wall-text"
                ref={boxRef}
                rows={2}
                value={text}
                maxLength={MAX}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
                }}
                onPaste={(e) => {
                  const f = Array.from(e.clipboardData.files || [])[0];
                  if (f && can.photos) {
                    e.preventDefault();
                    addPhoto(f);
                  }
                }}
                placeholder={prompt}
                className="block w-full resize-none border-0 bg-transparent p-1 text-[15px] leading-relaxed text-zinc-900 placeholder-zinc-400 focus:outline-none focus:ring-0 dark:text-white"
              />
              {photo && (
                <div className="relative mt-2 inline-block">
                  <img src={photo} alt="Photo to post" className="max-h-64 rounded-2xl ring-1 ring-zinc-900/10" />
                  <button
                    onClick={() => setPhoto(null)}
                    aria-label="Remove photo"
                    className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <IconX className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-1 border-t border-zinc-900/[0.06] pt-3 dark:border-white/[0.06]">
            {can.photos && (
              <>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => { addPhoto(e.target.files?.[0]); e.target.value = ""; }} />
                <button onClick={() => fileRef.current?.click()} className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white" aria-label="Add a photo" title="Add a photo">
                  <IconPhoto className="h-5 w-5" />
                </button>
              </>
            )}
            <Popover className="relative">
              <Popover.Button className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white" aria-label="Add an emoji" title="Add an emoji">
                <IconMoodSmile className="h-5 w-5" />
              </Popover.Button>
              <Popover.Panel className="absolute left-0 z-30 mt-2">
                {({ close }) => (
                  <EmojiPicker
                    theme={pickerTheme}
                    emojiStyle={EmojiStyle.NATIVE}
                    lazyLoadEmojis
                    onEmojiClick={(d) => {
                      setText((t) => (t + d.emoji).slice(0, MAX));
                      close();
                      boxRef.current?.focus();
                    }}
                  />
                )}
              </Popover.Panel>
            </Popover>
            <span className={`ml-auto mr-3 text-xs tabular-nums ${remaining < 200 ? "text-amber-600" : "text-zinc-400"}`}>
              {remaining < 500 ? `${remaining} left` : ""}
            </span>
            <button
              onClick={submit}
              disabled={posting || (!text.trim() && !photo)}
              className="bg-primary inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {posting && <IconLoader2 className="h-4 w-4 animate-spin" />}
              Post
            </button>
          </div>
        </div>
      )}

      {/* Feed */}
      {posts.length === 0 ? (
        <div className="mt-10 rounded-[22px] border border-dashed border-zinc-300 px-6 py-14 text-center dark:border-zinc-700">
          <IconMessageCircle className="mx-auto h-8 w-8 text-zinc-400" />
          <p className="mt-3 font-semibold text-zinc-900 dark:text-white">Nothing on the wall yet</p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{can.post ? "Be the first to post something." : "Posts from your team will show up here."}</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {posts.map((post) => {
            const own = post.author.userid === viewerId;
            const myReaction = post.reactions.find((r) => r.mine)?.emoji;
            return (
              <li key={post.id} className="rounded-[22px] bg-white p-4 shadow-sm ring-1 ring-zinc-900/5 sm:p-5 dark:bg-zinc-800 dark:ring-white/[0.06]">
                <div className="flex items-start gap-3">
                  <Avatar author={post.author} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-zinc-900 dark:text-white">{post.author.username || "Unknown"}</span>
                      {post.author.rankName && (
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">{post.author.rankName}</span>
                      )}
                      {post.author.departments.slice(0, 3).map((d) => (
                        <span key={d.id} className="rounded-full px-2 py-0.5 text-xs font-medium text-white" style={{ backgroundColor: d.color || "#676c63" }}>
                          {d.name}
                        </span>
                      ))}
                    </div>
                    <time dateTime={post.createdAt} title={moment(post.createdAt).format("LLLL")} className="text-xs text-zinc-500 dark:text-zinc-400">
                      {moment(post.createdAt).fromNow()}
                    </time>
                  </div>
                  {(own || can.deleteAny) && (
                    <button
                      onClick={() => setConfirmDelete(post)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      aria-label="Delete post"
                      title="Delete post"
                    >
                      <IconTrash className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {post.content && (
                  <div className="prose prose-sm prose-zinc mt-3 max-w-none break-words text-[15px] leading-relaxed dark:prose-invert prose-a:text-crew-700 dark:prose-a:text-crew-300 prose-p:my-1.5">
                    <ReactMarkdown rehypePlugins={[rehypeSanitize]}>{post.content}</ReactMarkdown>
                  </div>
                )}
                {post.imageUrl && (
                  <button onClick={() => setLightbox(post.imageUrl)} className="mt-3 inline-block max-w-full overflow-hidden rounded-2xl ring-1 ring-zinc-900/10 dark:ring-white/10" aria-label="Open photo">
                    <img src={post.imageUrl} alt={`Photo posted by ${post.author.username || "a team member"}`} loading="lazy" className="block max-h-[480px] max-w-full" />
                  </button>
                )}

                {(post.reactions.length > 0 || can.react) && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {post.reactions.map((r) => (
                      <button
                        key={r.emoji}
                        onClick={() => can.react && react(post, r.emoji)}
                        disabled={!can.react}
                        title={r.names.join(", ") + (r.count > r.names.length ? ` and ${r.count - r.names.length} more` : "")}
                        aria-pressed={r.mine}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm ring-1 transition ${
                          r.mine
                            ? "bg-crew-50 text-crew-800 ring-crew-300 dark:bg-crew-900/40 dark:text-crew-200 dark:ring-crew-700"
                            : "bg-zinc-50 text-zinc-700 ring-zinc-900/10 hover:bg-zinc-100 dark:bg-zinc-700/50 dark:text-zinc-200 dark:ring-white/10"
                        }`}
                      >
                        <span>{r.emoji}</span>
                        <span className="text-xs font-semibold tabular-nums">{r.count}</span>
                      </button>
                    ))}
                    {can.react && (
                      <Popover className="relative">
                        <Popover.Button className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 ring-1 ring-zinc-900/10 hover:bg-zinc-100 hover:text-zinc-700 dark:ring-white/10 dark:hover:bg-zinc-700 dark:hover:text-white" aria-label="Add a reaction">
                          <IconMoodPlus className="h-4 w-4" />
                        </Popover.Button>
                        <Popover.Panel className="absolute left-0 z-30 mt-2">
                          {({ close }) => (
                            <div className="rounded-2xl bg-white p-2 shadow-xl ring-1 ring-zinc-900/10 dark:bg-zinc-800 dark:ring-white/10">
                              <div className="flex gap-1">
                                {QUICK.map((e) => (
                                  <button
                                    key={e}
                                    onClick={() => { react(post, e); close(); }}
                                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xl hover:bg-zinc-100 dark:hover:bg-zinc-700 ${myReaction === e ? "bg-crew-50 dark:bg-crew-900/40" : ""}`}
                                    aria-label={`React with ${e}`}
                                  >
                                    {e}
                                  </button>
                                ))}
                              </div>
                              <details className="mt-1">
                                <summary className="cursor-pointer list-none rounded-full px-2 py-1 text-center text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-700">More emoji</summary>
                                <div className="mt-2">
                                  <EmojiPicker theme={pickerTheme} emojiStyle={EmojiStyle.NATIVE} lazyLoadEmojis onEmojiClick={(d) => { react(post, d.emoji); close(); }} />
                                </div>
                              </details>
                            </div>
                          )}
                        </Popover.Panel>
                      </Popover>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {nextBefore && (
        <div className="mt-6 text-center">
          <button onClick={loadMore} disabled={loadingMore} className="inline-flex items-center gap-2 rounded-full border border-zinc-900/10 bg-white px-5 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-white/10 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700">
            {loadingMore && <IconLoader2 className="h-4 w-4 animate-spin" />}
            Show older posts
          </button>
        </div>
      )}

      {/* Delete confirmation */}
      <Transition show={!!confirmDelete} as={Fragment}>
        <Dialog onClose={() => setConfirmDelete(null)} className="relative z-50">
          <div className="fixed inset-0 bg-black/40" aria-hidden="true" />
          <div className="fixed inset-0 flex items-center justify-center p-4">
            <Dialog.Panel className="w-full max-w-sm rounded-[22px] bg-white p-6 shadow-xl dark:bg-zinc-800">
              <Dialog.Title className="text-lg font-semibold text-zinc-900 dark:text-white">Delete this post?</Dialog.Title>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
                {confirmDelete && confirmDelete.author.userid !== viewerId ? `This removes ${confirmDelete.author.username || "their"}’s post for everyone.` : "It’ll be removed for everyone."}
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button onClick={() => setConfirmDelete(null)} className="rounded-full px-4 py-2 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700">Cancel</button>
                <button onClick={remove} className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Delete post</button>
              </div>
            </Dialog.Panel>
          </div>
        </Dialog>
      </Transition>

      {/* Photo viewer */}
      <Transition show={!!lightbox} as={Fragment}>
        <Dialog onClose={() => setLightbox(null)} className="relative z-50">
          <div className="fixed inset-0 bg-black/80" aria-hidden="true" />
          <div className="fixed inset-0 flex items-center justify-center p-4">
            <Dialog.Panel className="relative">
              <Dialog.Title className="sr-only">Photo</Dialog.Title>
              {lightbox && <img src={lightbox} alt="" className="max-h-[88vh] max-w-[92vw] rounded-2xl" />}
              <button onClick={() => setLightbox(null)} aria-label="Close photo" className="absolute -right-3 -top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-zinc-900 shadow-lg">
                <IconX className="h-4 w-4" />
              </button>
            </Dialog.Panel>
          </div>
        </Dialog>
      </Transition>
    </div>
  );
};

Wall.layout = Workspace;
export default Wall;
