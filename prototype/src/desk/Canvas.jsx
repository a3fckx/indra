import { searchableChats } from "./search.mjs";
import {
  Plus,
  BookOpen,
  FlaskConical,
  NotebookPen,
  AtSign,
  Command,
  Search,
  Menu,
  SquarePen,
  Terminal,
  Moon,
  Sun,
  Ellipsis,
  Settings2,
  MessageCircle,
} from "lucide-react";
import React, { useState, useEffect, useRef } from "react";
import { Signal } from "./Inbox.jsx";

function usePopup() {
  const [popup, set] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    if (!popup) return;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) set("");
    };
    const keys = (e) => {
      if (e.key === "Escape") {
        ref.current?.querySelector("[aria-expanded=true]")?.focus();
        set("");
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", keys);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", keys);
    };
  }, [popup]);
  return {
    ref,
    popup,
    set,
    toggle: (name) => set((p) => (p === name ? "" : name)),
  };
}
export function Header({
  preview,
  project,
  urgent,
  unread,
  tab,
  tabs,
  open,
  showRail,
  newChat,
  terminal,
  showTerm,
  toggleTheme,
  dark,
  control,
  collapsed,
  collapse,
}) {
  const { ref, popup, set, toggle } = usePopup();
  function go(fn) {
    set("");
    fn();
  }
  const tools = (
    <>
      <button
        className="dk-icon"
        aria-label="Toggle terminal"
        title="Indra Terminal"
        aria-pressed={terminal}
        onClick={() => go(() => showTerm(!terminal))}
      >
        <Terminal />
        <span>Terminal</span>
      </button>
      <button
        className="dk-icon"
        aria-label={dark ? "Paper theme" : "Night theme"}
        onClick={() => go(toggleTheme)}
      >
        {dark ? <Sun /> : <Moon />}
        <span>{dark ? "Paper" : "Night"} theme</span>
      </button>
    </>
  );
  return (
    <header ref={ref} className="dk-header">
      <button
        className="dk-icon dk-mobile dk-hamburger"
        aria-label="Show sidebar"
        onClick={() => go(() => showRail(true))}
      >
        <Menu />
        {(urgent || unread) && (
          <Signal
            urgent={urgent}
            label={urgent ? "Decision waiting" : "New brief"}
          />
        )}
      </button>
      {collapsed && (
        <button
          className="dk-icon dk-restore"
          aria-label="Expand sidebar"
          onClick={() => collapse(false)}
        >
          <Menu />
        </button>
      )}
      {!preview && project && (
        <button
          type="button"
          className="dk-project-crumb"
          title={project}
          aria-label={"Project overview · " + project}
          aria-current={tab === "project" ? "page" : undefined}
          onClick={() => go(() => open("project"))}
        >
          {project}
        </button>
      )}
      <nav className="dk-views" aria-label="Research views">
        {Object.entries(tabs).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => go(() => open(id))}
            onKeyDown={(event) => {
              const keys = Object.keys(tabs);
              const index = keys.indexOf(id);
              const target = {
                ArrowRight: (index + 1) % keys.length,
                ArrowLeft: (index + keys.length - 1) % keys.length,
                Home: 0,
                End: keys.length - 1,
              }[event.key];
              if (
                target == null ||
                event.altKey ||
                event.ctrlKey ||
                event.metaKey
              )
                return;
              event.preventDefault();
              event.currentTarget.parentElement.children[target].focus();
              if (target !== index) go(() => open(keys[target]));
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="dk-tools">
        {!preview && (
          <button
            className="dk-icon dk-mobile dk-quick-chat"
            aria-label="New chat"
            title="New chat"
            onClick={() => go(newChat)}
          >
            <SquarePen />
          </button>
        )}
        <button
          className="dk-icon dk-mobile"
          aria-label="More options"
          aria-expanded={popup === "more"}
          onClick={() => toggle("more")}
        >
          <Ellipsis />
        </button>
        <div
          className={
            "dk-tool-options" + (popup === "more" ? " dk-visible" : "")
          }
        >
          {!preview && (
            <button
              type="button"
              className="dk-icon dk-menu-chat"
              onClick={() => go(newChat)}
            >
              <SquarePen />
              <span>New chat</span>
            </button>
          )}
          {tools}
          {!preview && (
            <button
              className="dk-icon dk-small-only"
              onClick={() => go(() => control("settings"))}
            >
              <Settings2 />
              Settings
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
export function AddMenu({ text, type, field, control, data, tid }) {
  const { popup, ref, toggle, set } = usePopup();
  const match = text.match(/(?:^|\s)@([\p{L}\p{N}_-]*)$/u);
  const [hide, suppress] = useState(null);
  useEffect(() => {
    suppress(null);
  }, [text]);
  const mention = !!match && hide !== text;
  const choices = [
    ...(data.studies || []).map((s) => [s.id, s.title, FlaskConical]),
    ...searchableChats(data)
      .filter((t) => t.id !== tid)
      .map((t) => [t.id, t.question, MessageCircle]),
  ]
    .filter(
      ([id, title]) =>
        match &&
        (id + " " + title).toLowerCase().includes(match[1].toLowerCase()),
    )
    .slice(0, 6);
  function insert(value) {
    set("");
    suppress(null);
    type(value);
    field.current.focus();
  }
  function pick(name) {
    set("");
    if (name === "commands") return insert("/");
    if (name === "mention")
      return insert(text + (text && !text.endsWith(" ") ? " " : "") + "@");
    control(name);
  }
  const menu = [
    ["sources", "Project sources", BookOpen],
    ["discover", "New study", FlaskConical],
    ["notebook", "Notebook", NotebookPen],
    ["mention", "Mention study or chat", AtSign],
    ["search", "Search project", Search],
    ...(!text ? [["commands", "All commands", Command]] : []),
  ];
  useEffect(() => {
    if (!mention) return;
    const cancel = (e) => {
      if (e.key === "Escape") suppress(text);
    };
    const outside = (e) => {
      if (!ref.current?.contains(e.target) && field.current !== e.target)
        suppress(text);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", cancel);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", cancel);
    };
  }, [mention, text]);
  return (
    <div
      ref={ref}
      className="dk-add"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          set("");
          suppress(text);
          field.current.focus();
        }
        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
          e.preventDefault();
          const items = [
            ...ref.current.querySelectorAll(".dk-commands button"),
          ];
          const current = items.indexOf(e.target);
          items[
            (current + items.length + (e.key === "ArrowDown" ? 1 : -1)) %
              items.length
          ]?.focus();
        }
      }}
    >
      <button
        type="button"
        aria-label="Chat commands"
        title="Add context or start a study"
        aria-expanded={!!popup || mention}
        className="dk-icon dk-command-button"
        onClick={() => {
          if (mention) {
            suppress(text);
            return;
          }
          toggle("add");
        }}
      >
        <Plus />
      </button>
      {(popup || mention) && (
        <div
          className="dk-commands dk-popover"
          role="group"
          aria-label={mention ? "Project mentions" : "Add to chat"}
        >
          {mention ? (
            choices.length ? (
              choices.map(([id, title, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    insert(
                      text.slice(0, text.lastIndexOf("@")) + "@" + id + " ",
                    )
                  }
                >
                  <Icon />
                  <span>{title}</span>
                  <small>{id}</small>
                </button>
              ))
            ) : (
              <p>No matching studies or chats.</p>
            )
          ) : (
            menu.map(([id, title, Icon]) => (
              <button key={id} type="button" onClick={() => pick(id)}>
                <Icon />
                {title}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
