"""
Always-On Memory Agent — Dashboard

Streamlit UI that connects to the always-on memory agent via HTTP API.
Visualizes memories, runs queries, and triggers operations.

Usage:
    # First start the agent:
    npm run build && npm start

    # Then start the dashboard:
    streamlit run dashboard.py
"""

import time
from pathlib import Path

import requests
import streamlit as st

AGENT_URL = "http://localhost:8889"
INBOX_DIR = Path("./inbox")

UPLOAD_EXTENSIONS = [
    "txt", "md", "json", "csv", "log", "xml", "yaml", "yml",
    "png", "jpg", "jpeg", "gif", "webp", "bmp", "svg",
    "mp3", "wav", "ogg", "flac", "m4a", "aac",
    "mp4", "webm", "mov", "avi", "mkv",
    "pdf",
]

def api_get(path: str) -> dict | None:
    try:
        r = requests.get(f"{AGENT_URL}{path}", timeout=30)
        return r.json()
    except Exception as e:
        st.error(f"Agent not reachable: {e}")
        return None


def api_post(path: str, data: dict) -> dict | None:
    try:
        r = requests.post(f"{AGENT_URL}{path}", json=data, timeout=120)
        return r.json()
    except Exception as e:
        st.error(f"Agent not reachable: {e}")
        return None


def render_memory_card(m: dict):
    entities = m.get("entities", [])
    topics = m.get("topics", [])
    connections = m.get("connections", [])
    importance = m.get("importance", 0.5)

    # Accent color based on importance
    if importance >= 0.7:
        accent = "#8B5CF6"
    elif importance >= 0.4:
        accent = "#6366F1"
    else:
        accent = "#4B5563"

    # Build tag spans
    tags_html = "".join(
        f'<span style="background:rgba(139,92,246,0.12);color:#A78BFA;padding:3px 10px;'
        f'border-radius:6px;font-size:12px;font-weight:500;">{t}</span>'
        for t in topics
    )
    entities_html = "".join(
        f'<span style="background:rgba(99,102,241,0.12);color:#818CF8;padding:3px 10px;'
        f'border-radius:6px;font-size:12px;font-weight:500;">{e}</span>'
        for e in entities[:5]
    )

    source_text = f"  ·  {m.get('source', '')}" if m.get('source') else ""

    card = (
        f'<div style="background:#16161D;border-radius:12px;padding:20px;margin:12px 0;'
        f'border-left:3px solid {accent};">'
        f'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">'
        f'<span style="color:#E4E4E7;font-weight:600;font-size:14px;">Memory #{m["id"]}</span>'
        f'<span style="color:#52525B;font-size:12px;">{m.get("created_at", "")[:16]}{source_text}</span>'
        f'</div>'
        f'<p style="color:#A1A1AA;margin:0 0 14px 0;font-size:14px;line-height:1.6;">{m["summary"]}</p>'
        f'<div style="display:flex;gap:6px;flex-wrap:wrap;">{tags_html}{entities_html}</div>'
        f'</div>'
    )
    st.markdown(card, unsafe_allow_html=True)


def main():
    st.set_page_config(
        page_title="Always-On Memory Agent",
        page_icon="🧠",
        layout="wide",
        initial_sidebar_state="expanded",
    )

    # Scoped CSS for custom components only (cards, stats, etc.)
    st.markdown(
        """<style>
        /* Override Streamlit header background */
        header[data-testid="stHeader"],
        header[data-testid="stHeader"] > div {
            background-color: #0E0E12 !important;
        }

        /* Stat cards */
        .stat-card {
            background: #16161D;
            border-radius: 10px;
            padding: 16px;
            text-align: center;
        }
        .stat-number {
            font-size: 28px;
            font-weight: 700;
            color: #A78BFA;
            line-height: 1.2;
        }
        .stat-label {
            font-size: 11px;
            color: #52525B;
            text-transform: uppercase;
            letter-spacing: 0.1em;
            margin-top: 4px;
        }

        /* Online indicator */
        .status-dot {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            display: inline-block;
            margin-right: 8px;
            animation: pulse 2s ease-in-out infinite;
        }
        .status-dot.online { background: #22C55E; }
        .status-dot.offline { background: #EF4444; animation: none; }
        @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.5; }
        }

        /* Button styling */
        .stButton > button {
            border-radius: 8px;
            font-weight: 500;
            transition: all 0.15s ease;
        }
        </style>""",
        unsafe_allow_html=True,
    )

    # Sidebar
    with st.sidebar:
        # Logo / Title
        st.markdown(
            '<div style="text-align:center;padding:16px 0 24px;">'
            '<span style="font-size:32px;">🧠</span>'
            '<h2 style="color:#E4E4E7;font-size:18px;font-weight:600;margin:8px 0 0 0;">Memory Agent</h2>'
            '<p style="color:#52525B;font-size:12px;margin:4px 0 0 0;">Always-on memory layer</p>'
            '</div>',
            unsafe_allow_html=True,
        )

        # Status
        st.markdown(
            '<p style="color:#52525B;font-size:11px;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:12px;">Status</p>',
            unsafe_allow_html=True,
        )
        stats = api_get("/status")
        if stats:
            st.markdown(
                '<div class="stat-card">'
                '<div style="display:flex;align-items:center;justify-content:center;">'
                '<span class="status-dot online"></span>'
                '<span style="color:#22C55E;font-weight:500;font-size:13px;">Online</span>'
                '</div></div>',
                unsafe_allow_html=True,
            )
            st.markdown('<div style="height:16px;"></div>', unsafe_allow_html=True)

            # Stats grid
            col1, col2 = st.columns(2)
            with col1:
                st.markdown(
                    f'<div class="stat-card">'
                    f'<div class="stat-number">{stats.get("total_memories", 0)}</div>'
                    f'<div class="stat-label">Memories</div></div>',
                    unsafe_allow_html=True,
                )
            with col2:
                st.markdown(
                    f'<div class="stat-card">'
                    f'<div class="stat-number" style="color:#6366F1;">{stats.get("unconsolidated", 0)}</div>'
                    f'<div class="stat-label">Pending</div></div>',
                    unsafe_allow_html=True,
                )
            st.markdown(
                f'<div class="stat-card" style="margin-top:10px;">'
                f'<div class="stat-number" style="font-size:20px;color:#52525B;">{stats.get("consolidations", 0)}</div>'
                f'<div class="stat-label">Consolidations</div></div>',
                unsafe_allow_html=True,
            )
        else:
            st.markdown(
                '<div class="stat-card">'
                '<div style="display:flex;align-items:center;justify-content:center;">'
                '<span class="status-dot offline"></span>'
                '<span style="color:#EF4444;font-weight:500;font-size:13px;">Offline</span>'
                '</div></div>',
                unsafe_allow_html=True,
            )
            st.info("Start the agent:\n```\nnpm run build && npm start\n```")

        # Endpoint
        st.markdown('<div style="height:24px;"></div>', unsafe_allow_html=True)
        st.markdown(
            f'<p style="color:#3F3F46;font-size:11px;text-align:center;">{AGENT_URL}</p>',
            unsafe_allow_html=True,
        )

    # Main content
    st.markdown(
        '<div style="text-align:center;padding:24px 0 16px;">'
        '<h1 style="color:#E4E4E7;font-size:32px;font-weight:700;margin:0;">'
        'Always-On Memory Agent</h1>'
        '<p style="color:#52525B;font-size:14px;margin:8px 0 0 0;">'
        'Processes, consolidates, and connects information 24/7</p>'
        '</div>',
        unsafe_allow_html=True,
    )

    # Tabs
    tab_ingest, tab_query, tab_memories = st.tabs(["📥 Ingest", "🔍 Query", "🧠 Memory Bank"])

    with tab_ingest:
        st.markdown("#### Feed information into memory")
        st.markdown(
            '<p style="color:#52525B;font-size:13px;">'
            'Paste text, enter a URL, or drop files in <code style="background:#1C1C25;padding:2px 6px;border-radius:4px;">./inbox</code>. '
            'The <strong style="color:#A78BFA;">Ingest Agent</strong> processes everything automatically.</p>',
            unsafe_allow_html=True,
        )

        input_text = st.text_area(
            "Input",
            height=150,
            placeholder="Paste text here...",
            label_visibility="collapsed",
        )

        if st.button("Process into Memory", type="primary", use_container_width=True):
            if input_text.strip():
                with st.spinner("Ingest Agent processing..."):
                    t0 = time.time()
                    result = api_post("/ingest", {"text": input_text, "source": "dashboard"})
                    elapsed = time.time() - t0
                if result:
                    st.success(f"Processed in {elapsed:.1f}s")
                    st.markdown(result.get("response", ""))

        st.markdown("---")
        st.markdown("#### Ingest from URL")
        st.markdown(
            '<p style="color:#52525B;font-size:13px;">'
            'Enter a URL to fetch and store its content as a memory.</p>',
            unsafe_allow_html=True,
        )

        url_input = st.text_input(
            "URL",
            placeholder="https://example.com/article",
            label_visibility="collapsed",
        )

        if st.button("Fetch and Store URL", use_container_width=True):
            if url_input.strip():
                with st.spinner("Fetching URL content..."):
                    t0 = time.time()
                    result = api_post("/ingest-url", {"url": url_input.strip()})
                    elapsed = time.time() - t0
                if result:
                    st.success(f"Fetched and processed in {elapsed:.1f}s")
                    st.markdown(result.get("response", ""))

        st.markdown("---")
        st.markdown("#### Upload Files")
        st.markdown(
            '<p style="color:#52525B;font-size:13px;">'
            'Upload images, audio, video, PDFs, or text files. '
            'They\'ll be saved to <code style="background:#1C1C25;padding:2px 6px;border-radius:4px;">./inbox</code> '
            'and processed automatically.</p>',
            unsafe_allow_html=True,
        )

        uploaded_files = st.file_uploader(
            "Drop files here",
            type=UPLOAD_EXTENSIONS,
            accept_multiple_files=True,
            label_visibility="collapsed",
        )

        if uploaded_files:
            INBOX_DIR.mkdir(parents=True, exist_ok=True)
            for uf in uploaded_files:
                dest = INBOX_DIR / uf.name
                if dest.exists():
                    st.warning(f"**{uf.name}** already exists in inbox, skipping.")
                    continue
                dest.write_bytes(uf.getvalue())
                st.success(f"**{uf.name}** saved to inbox — agent will process it shortly.")

        st.markdown("---")
        st.markdown("#### Consolidate Memories")
        st.markdown(
            '<p style="color:#52525B;font-size:13px;">'
            'The <strong style="color:#A78BFA;">Consolidate Agent</strong> runs automatically every 30 minutes. '
            'Trigger it manually here.</p>',
            unsafe_allow_html=True,
        )
        if st.button("Run Consolidation", use_container_width=True):
            with st.spinner("Consolidate Agent processing..."):
                t0 = time.time()
                result = api_post("/consolidate", {})
                elapsed = time.time() - t0
            if result:
                st.success(f"Consolidated in {elapsed:.1f}s")
                st.markdown(result.get("response", ""))

    with tab_query:
        st.markdown("#### Ask your memory anything")
        st.markdown(
            '<p style="color:#52525B;font-size:13px;">'
            'The <strong style="color:#A78BFA;">Query Agent</strong> searches all memories '
            'and synthesizes answers with citations.</p>',
            unsafe_allow_html=True,
        )

        question = st.text_input(
            "Question",
            placeholder="What do you know about AI agents?",
            label_visibility="collapsed",
        )

        sample_qs = [
            "What are the main themes across everything you remember?",
            "What connections do you see between different memories?",
            "What should I focus on based on what you know?",
            "Summarize everything in 3 bullet points.",
        ]
        cols = st.columns(2)
        for i, sq in enumerate(sample_qs):
            with cols[i % 2]:
                if st.button(sq, use_container_width=True):
                    question = sq

        if question:
            with st.spinner("Query Agent searching memory..."):
                t0 = time.time()
                result = api_get(f"/query?q={question}")
                elapsed = time.time() - t0
            if result:
                st.markdown(
                    f'<div style="background:#16161D;border-radius:12px;padding:20px;margin:16px 0;'
                    f'border-left:3px solid #8B5CF6;">'
                    f'<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">'
                    f'<span style="background:rgba(139,92,246,0.15);color:#A78BFA;padding:4px 10px;'
                    f'border-radius:6px;font-size:12px;font-weight:500;">{elapsed:.1f}s</span>'
                    f'</div>'
                    f'<div style="color:#D4D4D8;line-height:1.7;font-size:14px;">'
                    f'{result.get("answer", "")}</div></div>',
                    unsafe_allow_html=True,
                )

    with tab_memories:
        st.markdown("#### Stored Memories")
        data = api_get("/memories")
        if data and data.get("memories"):
            for m in data["memories"]:
                col_card, col_del = st.columns([10, 1])
                with col_card:
                    render_memory_card(m)
                with col_del:
                    if st.button("×", key=f"del_{m['id']}", help=f"Delete memory #{m['id']}"):
                        result = api_post("/delete", {"memory_id": m["id"]})
                        if result and result.get("status") == "deleted":
                            st.toast(f"Deleted memory #{m['id']}")
                            st.rerun()

            st.markdown("---")
            with st.expander("Danger Zone"):
                st.markdown(
                    '<p style="color:#EF4444;font-size:13px;">'
                    'This will permanently delete all memories, consolidations, '
                    'and processed file history.</p>',
                    unsafe_allow_html=True,
                )
                if st.button("Clear All Memories", type="primary", use_container_width=True):
                    result = api_post("/clear", {})
                    if result:
                        st.toast(f"Cleared {result.get('memories_deleted', 0)} memories")
                        st.rerun()
        else:
            st.info("No memories yet. Ingest some information or drop files in ./inbox")


if __name__ == "__main__":
    main()
