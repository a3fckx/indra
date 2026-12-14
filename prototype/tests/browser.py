from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, tempfile, os, socket, atexit, sys, json

tmp = tempfile.TemporaryDirectory(dir=os.environ.get("INDRA_TEST_ROOT"))
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = str(sock.getsockname()[1])
srv = subprocess.Popen(
    ["node", "service/server.mjs"],
    cwd=Path(__file__).resolve().parents[1],
    stdout=subprocess.PIPE,
    text=True,
    env={**os.environ, "INDRA_STORE": tmp.name + "/ui.json", "PORT": port},
)
atexit.register(srv.wait)
atexit.register(srv.terminate)
assert "Indra listening" in srv.stdout.readline()

with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chrome")
    errs = []
    page = b.new_page(viewport={"width": 1290, "height": 840})
    page.set_default_timeout(4000)
    page.on("pageerror", lambda e: errs.append(str(e)))
    url = "http://127.0.0.1:" + port + "/#"

    def btn(t):
        return page.get_by_role("button", name=t, exact=True)

    def goto(path):
        page.goto(url + path)
        page.wait_for_function("(path) => location.hash.slice(1) === path", arg=path)
        page.wait_for_selector("main")
        page.wait_for_function('document.fonts.status=="loaded"')
        page.evaluate(
            "new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))"
        )

    for w in [1290, 375, 768]:
        page.set_viewport_size({"width": w, "height": 860})
        for path in [
            "everything","tree","agents","agents/connect","agents/cluster","network","graph/R1","graph/R2","hub/prithvi","hub/climate-fever",
            "today",
            "tasks",
            "thread/I1/evidence/R3",
            "library/notes",
            "library/artifacts",
            "library/code",
            "library/bundles",
            "project",
            "project/agents",
            "thread/I1/notebook",
            "project/skills",
            "threads",
            "thread/I1",
            "thread/I1/tree",
            "thread/I1/evidence/R2",
            "thread/I1/files",
            "thread/I1/cli",
            "compute",
            "journal",
            "article/0",
            "article/1",
            "article/2",
            "org",
            "people",
            "atlas",
            "benchmark",
            "hub",
            "hub/local.indra.icon",
        ]:
            goto(path)
            assert page.locator("main").is_visible(), path
            if page.evaluate("document.documentElement.scrollWidth > innerWidth+1"):
                errs.append("overflow " + str(w) + " " + path)
        print("checked", w)
    # A pending calculation is the same decision wherever a researcher encounters it.
    for width in (375, 1360):
        page.set_viewport_size({"width": width, "height": 860})
        for route in ("everything", "thread/I1", "compute", "tasks", "today", "thread/I1/evidence/R3"):
            goto(route)
            card = page.locator('article.plan-card[data-id="R3"]')
            assert card.count() == 1
            for name in ("Approve & run", "Edit plan", "Decline"):
                assert card.get_by_role("button", name=name, exact=True).is_enabled()
            if route in ("everything", "thread/I1"):
                assert card.evaluate("""el=>el.getBoundingClientRect().bottom <=
                    document.querySelector("form.composer").getBoundingClientRect().top + 1"""), (width, route)
    page.set_viewport_size({"width": 1360, "height": 920})
    goto("everything")
    message = page.get_by_label("Message Indra")
    message.fill("Unsent question about R2")
    btn("Explore graph").click()
    page.wait_for_url("**/#graph/R2")
    day = page.get_by_label("Inspect day")
    btn("Error").click()
    day.press("End")
    btn("Evidence").click()
    page.wait_for_url("**/#thread/I1/evidence/R2")
    assert day.input_value() == "63" and btn("Error").get_attribute("aria-pressed") == "true"
    page.go_back()
    page.wait_for_url("**/#graph/R2")
    assert day.input_value() == "63"
    page.go_back()
    assert message.input_value() == "Unsent question about R2"
    goto("thread/I1")
    assert message.input_value() == "Unsent question about R2"
    message.fill("")
    goto("compute")
    btn("Connect SSH").click()
    page.get_by_label("Host alias").wait_for()
    assert page.url.endswith("#agents/cluster")
    goto("hub")
    btn("Pin to project · CHIRTS-ERA5 daily").click()
    btn("Unpin from project · CHIRTS-ERA5 daily").click()
    btn("Pin to project · CHIRTS-ERA5 daily").wait_for()
    assert page.url.endswith("#hub") and not page.locator("iframe").count()
    print("same plan controls, composer clearance, draft return, direct cluster and hub actions verified")
    goto("tasks")
    page.locator('[data-id="R2"]').get_by_text("0 / 64 within tolerance", exact=True).wait_for()
    btn("Scheduled").click()
    page.get_by_text("Check for changes to local agent files",exact=True).wait_for()
    btn("All").click()
    btn("This screen as data").click()
    page.get_by_text("indra://phi9/indra-pilot/tasks",exact=True).wait_for()
    page.get_by_text("Connect an OpenCode client",exact=True).click()
    page.get_by_text("./indra.mjs connect",exact=True).wait_for()
    btn("Close").click()
    if os.environ.get("INDRA_PREVIEW"):
        for path, name in [("today","today"),("tasks","tasks"),("thread/I1","thread"), ("thread/I1/evidence/R3","decision"),("library/bundles","checks"),("library/code","code"),("project/agents","agents"),("thread/I1/notebook","notebook")]:
            goto(path)
            page.screenshot(path="previews/"+name+".png",full_page=True)
            if name in ("tasks","decision"):
                btn("Night theme").click()
                page.wait_for_timeout(220)
                page.screenshot(path="previews/"+name+"-night.png",full_page=True)
                btn("Paper theme").click()
                page.wait_for_timeout(180)
    goto("thread/I1/evidence/R3")
    btn("Yes").click()
    page.get_by_text("Feedback saved. Approval is separate.").wait_for()
    page.reload()
    btn("Approve & run").wait_for()
    assert btn("Yes").get_attribute("aria-pressed")=="true"
    goto("today")
    btn("Night theme").click()
    btn("Paper theme").click()
    page.get_by_label("Message Indra").fill("Test hot area above 298 K at zoom 2")
    btn("Send message").click()
    btn("Review plan").click()
    page.get_by_text("Review the local plan").wait_for()
    assert "298 K" in page.locator(".report").inner_text()
    btn("Approve & run").click()
    page.locator(".metric").wait_for(timeout=6500)
    print("run", page.locator(".metric").inner_text())
    with page.expect_download() as dl:
        page.get_by_text("Evidence JSON").click()
    print("download", dl.value.suggested_filename)
    btn("Plan replay").click()
    btn("Decline").click()
    btn("Branch test").click()
    page.get_by_label("Hypothesis", exact=True).fill("Test a new method")
    page.get_by_role("combobox", name="Method").select_option("first")
    btn("Prepare local plan").click()
    page.get_by_text("Review the local plan").wait_for()
    print("branch", page.locator(".report").inner_text()[:135])
    btn("Thread").click()
    btn("Open tools").click()
    btn("Run CLI command").click()
    page.locator(".terminal pre").get_by_text("latest", exact=False).wait_for()
    goto("org")
    for name, val in dict(
        institution="Test lab",
        contact="Example",
        id="org.example.study",
        name="Station reports",
        purpose="Station analytics",
        endpoint="https://example.org/data",
        operation="read",
        location="Lab",
        scope="read",
        cost="none",
        reference="pending",
        license="private",
        citation="Test",
    ).items():
        page.locator("[name=" + name + "]").fill(val)
    btn("Validate & save private draft").click()
    print(
        page.locator("form:invalid").count(),
        page.locator(":invalid").evaluate_all(
            "els=>els.map(e=>[e.name,e.validationMessage])"
        ),
    )
    btn("Use in a thread").wait_for()
    btn("Reviews").click()
    page.get_by_label("Local review").fill("Review this test.")
    btn("Save review").click()
    page.locator(".comment").get_by_text("Review this test.").wait_for()
    print("saved review")
    page.reload()
    btn("Reviews").click()
    page.locator(".comment").get_by_text("Review this test.").wait_for()
    goto("today")
    btn("Search workspace").click()
    page.get_by_placeholder("Find a thread, capability or story").fill("station")
    page.get_by_role("dialog").get_by_text("Station reports").click()
    btn("Use in a thread").click()
    page.get_by_role("dialog").get_by_label("Message Indra").fill("Read this reference")
    page.get_by_role("dialog").get_by_label("Send message").click()
    page.get_by_text("Station reports", exact=True).wait_for()
    page.locator(".thread-top").wait_for()
    destination = page.url.split("#")[-1].split("/")[1]
    assert destination != "I1"
    goto("agents")
    page.locator('.work-line[data-id="reviewer"] .work-row').click()
    page.wait_for_url("**/#thread/" + destination)
    assert page.get_by_label("Research agent").count() == 0
    page.locator(".role-chooser").filter(has_text="Auto").first.wait_for()
    goto("project")
    btn("Find evidence").click()
    page.get_by_text("Local synthesis", exact=False).wait_for()
    goto("thread/I1/evidence/R2")
    btn("Save as skill").click()
    btn("Save private skill").click()
    btn("Run local replay test").click()
    btn("Promote for reuse").click()
    page.get_by_text("PROMOTED", exact=False).first.wait_for()
    goto("project/agents")
    page.get_by_role("button", name="Human review", exact=False).click()
    page.get_by_label("Local review").fill("Check aggregation order.")
    btn("Save review").click()
    page.locator(".comment").get_by_text("Check aggregation order.").wait_for()
    with page.expect_download() as md:
        btn("Export Markdown").click()
    content = md.value.path().read_text()
    assert "Check aggregation order." in content and "/receipts/R2" in content
    print("skills and notebook verified")
    goto("thread/I1")
    btn("Note").last.click()
    page.get_by_label("Personal text").fill("This is the private canary")
    btn("View my notes").click()
    page.reload()
    page.get_by_text("This is the private canary").first.wait_for()
    goto("thread/I1/evidence/R2")
    with page.expect_download() as script:
        page.get_by_text("Python replay", exact=True).click()
    check = json.loads(subprocess.check_output([sys.executable, script.value.path()]))
    assert check["matched"] == 64 and check["passed"] == 0
    btn("Artifact").click()
    page.get_by_label("Artifact text").fill("Review the area measurement")
    btn("Create artifact").click()
    page.get_by_text("Review the area measurement").click()
    page.get_by_label("Artifact text").fill("Reject this coarse estimate")
    btn("Save revision").click()
    page.get_by_text("Revision 2", exact=False).first.wait_for()
    goto("thread/I1/notebook")
    with page.expect_download() as md:
        btn("Export Markdown").click()
    content = md.value.path().read_text()
    assert "Reject this coarse estimate" in content
    assert "private canary" not in content
    assert "private canary" not in Path(tmp.name + "/ui.json").read_text()
    goto("library/code")
    btn("Explainer").click()
    with page.expect_download() as code:
        btn("Download agent").click()
    assert (
        code.value.path().read_text()
        == (Path(__file__).parents[1] / "agents/indra-explainer.md").read_text()
    )
    btn("Open Auto chat").click()
    page.locator(".dk-auto").wait_for()
    assert page.evaluate("window.indra.describe().agents") == ["auto"]
    goto("thread/I1")
    print("private notes, artifacts and agent code verified")
    if os.environ.get("INDRA_LIVE_TEST"):
        page.get_by_label("Message Indra").fill(
            "Explain the difference between R1 and R2."
        )
        btn("Send message").click()
        page.locator(".bot small").filter(has_text="Explainer").last.wait_for(
            timeout=125000
        )
        staged = Path(tmp.name + "/ui.json.runtime/config/opencode/agents/indra-explainer.md")
        expected = staged.read_text()
        staged.write_text("damaged")
        btn("Simplify").last.click()
        page.locator(".bot small").filter(has_text="Explainer").nth(1).wait_for(
            timeout=125000
        )
        jobs = json.loads(Path(tmp.name + "/ui.json").read_text())["turns"]
        assert jobs[-1]["session"] == jobs[-2]["session"]
        assert jobs[-1]["link"]["verified"] and jobs[-1]["component"] == "simplify"
        assert "agents/indra-explainer.md" in jobs[-1]["link"]["repaired"]
        assert staged.read_text() == expected
        assert "private canary" not in str(jobs)
        assert page.get_by_label("Research agent").count() == 0
        page.get_by_label("Message Indra").fill(
            "Suggest one follow-up for the failed hot area test."
        )
        btn("Send message").click()
        btn("Review proposed test").last.wait_for(timeout=125000)
        if os.environ.get("INDRA_PREVIEW"):
            page.locator(".bot").last.evaluate("e=>e.scrollIntoView({block:'center'})")
            page.screenshot(path="previews/agent-turn.png", full_page=True)
        btn("Review proposed test").last.click()
        assert page.get_by_role("dialog").get_by_role(
            "combobox", name="Method"
        ).input_value() in [
            "first",
            "area",
        ]
        btn("Prepare local plan").click()
        btn("Approve & run").wait_for()
        state = json.loads(Path(tmp.name + "/ui.json").read_text())
        assert state["turns"][-1]["role"] == "planner"
        assert state["turns"][-1]["session"] != jobs[-1]["session"]
        assert "private canary" not in str(state)
        print("live OpenCode, simplification and human gate verified")
    goto("library/bundles")
    btn("Components").click()
    page.get_by_text("Review evidence", exact=True).first.click()
    page.get_by_text("./indra.mjs component run review I1 R2",exact=True).wait_for()
    if os.environ.get("INDRA_PREVIEW"):
        page.screenshot(path="previews/bundles.png", full_page=True)
    goto("thread/I1")
    btn("This screen as data").click()
    page.get_by_text("indra://phi9/indra-pilot/chats/I1", exact=True).wait_for()
    btn("Close").click()
    def screen():
        return json.loads(subprocess.check_output(["./indra.mjs", "screen", "I1"], env={**os.environ, "PORT": port}))
    before = screen()
    btn("Branch").last.click()
    page.get_by_label("Comment", exact=True).fill("Does averaging first hide the hottest cells? #resolution")
    btn("Start sub-thread").click()
    btn("Make a task").click()
    btn("Remove task").wait_for()
    page.get_by_label("Sub-thread reply").fill("Check the failed R2 comparison.")
    btn("Reply").click()
    page.locator("#discussion .side-answer").first.wait_for()
    if os.environ.get("INDRA_LIVE_TEST"):
        page.locator("#discussion").get_by_role("button", name="Review", exact=True).click()
        page.locator("#discussion .side-answer small").filter(has_text="reviewer").wait_for(timeout=125000)
        j = json.loads(Path(tmp.name + "/ui.json").read_text())["turns"][-1]
        assert j["component"] == "critique" and j["link"]["verified"] and j["discussionId"]
        assert "private canary" not in j["prompt"]
    assert before == screen()
    if os.environ.get("INDRA_PREVIEW"):
        page.screenshot(path="previews/subthread.png", full_page=True)
    btn("Resolve").click()
    btn("Reopen").wait_for()
    goto("thread/I1/evidence/R2")
    btn("Comment").click()
    page.get_by_label("Tag a chart window").select_option(index=1)
    page.get_by_label("Comment", exact=True).fill("Compare the first window.")
    btn("Start sub-thread").click()
    page.locator("#discussion").get_by_text("Compare the first window.").wait_for()
    assert before == screen()
    print("component map, screen summary and side discussions verified")
    if os.environ.get("INDRA_LIVE_TEST"):
        goto("tasks")
        assert page.get_by_label("Task agent").count() == 0
        page.get_by_label("Task thread").select_option("I1")
        page.get_by_label("Task description").fill("Check R2 before we change the aggregation order.")
        btn("Add task").click()
        page.locator(".bot small").filter(has_text="Reviewer").last.wait_for(timeout=125000)
        status = json.loads(Path(tmp.name + "/ui.json").read_text())["turns"][-1]
        assert status["state"]=="COMPLETE" and status["link"]["verified"]
        assert before["runs"]==screen()["runs"]
        print("local agent task finished, run approval unchanged")
    # Approve an older plan after R4. A new result should replace the earlier chart in place.
    goto("thread/I1")
    page.locator('article.plan-card[data-id="R3"]').get_by_role("button", name="Approve & run").click()
    page.locator('.chat-side .result-list .work-line[data-id="R3"]').wait_for(timeout=8000)
    assert page.url.endswith("#thread/I1")
    assert page.locator(".chat-side .result-list .work-line").first.get_attribute("data-id") == "R3"
    assert "R3" in page.locator(".log .chart-link").inner_text()
    goto("everything")
    page.locator('[data-id="chart-R3"]').wait_for()
    assert page.locator(".news .result-card").count() == 1
    print("inline approval and latest completion verified")
    print("errors", errs)
    assert not errs
    b.close()
