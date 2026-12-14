"""Browser check of the local scientist workflow. Set INDRA_LIVE_TEST=1 for OpenCode."""
import json
import os
from pathlib import Path
import socket
import subprocess
from tempfile import TemporaryDirectory
from time import sleep
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright


def test_desk(base):
    def query():
        request = Request(base + '/graphql', data=json.dumps({
            "query": "{turns {id automatic state panel error session threadId role} watching panelReviews}"
        }).encode(), headers={"Content-Type": "application/json"})
        return json.load(urlopen(request, timeout=4))["data"]

    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome')
        errors = []
        page = browser.new_page(viewport={"width": 1360, "height": 880})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(6000)
        page.goto(base)

        def button(name):
            return page.get_by_role("button", name=name, exact=True)

        page.locator('.dk-welcome').wait_for()
        assert not page.locator('.dk-reply').count()
        expect(button('Home')).to_have_count(0)
        expect(button('Explore ICON')).to_have_count(0)
        expect(button('New chat')).to_have_attribute('aria-current','page')
        welcome=page.locator('.dk-welcome').text_content()
        button('New chat').click()
        expect(page.locator('.dk-welcome')).to_have_text(welcome)
        page.goto(base+'/#desk/chat/home')
        expect(page.locator('.dk-welcome')).to_have_text(welcome)
        expect(page.locator('.dk-chat-row[data-id=I1]')).to_have_count(1)
        field=page.get_by_label('Message Indra')
        page.set_viewport_size({'width':320,'height':760})
        button('Chat commands').click()
        expect(page.locator('.dk-commands')).to_be_visible()
        field.press('ArrowDown')
        page.keyboard.press('Escape')
        expect(field).to_have_value('')
        for phrase, close in [('Open my projects.', 'Close workspaces'),
                              ('/sources', 'Close sources'),
                              ('/profile', 'Close panel'),
                              ('/watch ocean temperature', 'Close panel'),
                              ('Search my chats for EERIE.', 'Close panel')]:
            field.fill(phrase)
            field.press('Enter')
            expect(button(close)).to_be_visible()
            if phrase.startswith('/watch'):
                expect(page.get_by_label('Repeat')).to_have_value('chats')
                expect(page.get_by_label('Research goal')).to_have_value('ocean temperature')
            if phrase.startswith('Search'):
                expect(page.locator('.dk-find input')).to_have_value('EERIE')
            button(close).click()
            expect(page.locator('dialog[open]')).to_have_count(0)
        assert not query()['turns']
        page.set_viewport_size({'width':1360,'height':880})
        page.keyboard.press('Control+k')
        page.locator('.dk-find input').fill('EERIE')
        page.locator('a.dk-result').first.wait_for()
        button('Close panel').click()
        button('Your profile').click()
        page.get_by_label('Answer length').select_option('Brief')
        button('Save profile').click()
        page.locator('dialog[open]').wait_for(state='hidden')
        page.reload()
        button('Your profile').click()
        expect(page.get_by_label('Answer length')).to_have_value('Brief')
        button('Reset').click()
        button('Save profile').click()
        page.locator('dialog[open]').wait_for(state='hidden')
        button('Tasks').click()
        button('Set a goal').click()
        expect(page.get_by_label('Repeat')).to_have_value('once')
        expect(button('Start goal')).to_be_disabled()
        button('Close panel').click()
        button('Workspaces and projects').click()
        button('Archive project ICON pilot').click()
        page.get_by_text('Archived projects',exact=False).click()
        button('Restore project ICON pilot').click()
        page.locator('.dk-directory .dk-project').first.wait_for()
        button('Close workspaces').click()
        button('Toggle terminal').click()
        prompt = page.get_by_label('Indra command')
        prompt.fill('note Test the notebook link')
        prompt.press('Enter')
        page.locator('.dk-log').get_by_text('Saved N1',exact=False).wait_for()
        prompt.fill('open N1')
        prompt.press('Enter')
        page.wait_for_url('**/#desk/notebook/N1')
        button('Close terminal').click()
        page.reload()
        page.locator('article[data-id=N1]').get_by_text('Test the notebook link',exact=True).wait_for()
        button('Chat').click()
        button('Feedback').click()
        note = page.get_by_role('dialog', name='Product feedback')
        note.get_by_label('What worked or needs fixing?').fill('Make the map easier to read.')
        button('Share feedback').click()
        note.get_by_text('Shared',exact=True).wait_for()
        button('Close feedback').click()
        page.reload()
        button('Feedback').click()
        note.get_by_text('Make the map easier to read.',exact=True).wait_for()
        button('Close feedback').click()
        button('Notebook').click()
        expect(page.get_by_text('Examples',exact=True)).to_have_count(0)
        page.locator('.dk-journal .dk-link').filter(has_text='R2 ·').click()
        button('Source chat').click()
        page.locator('.dk-comparison').first.wait_for()
        button('Branch here').click()
        page.locator('.dk-parent').wait_for()
        page.locator('.dk-chat-row[data-id=I2] .dk-file').click()
        page.locator('.dk-welcome').wait_for()
        button('Archived chats').click()
        page.locator('.dk-chat-row[data-id=I2] .dk-file').click()
        page.locator('.dk-chat-row[data-id=I2]').wait_for(state='hidden')
        button('Show chats').click()
        button('Notebook').click()
        page.locator('.dk-chat-row[data-id=I1] button').first.click()
        page.locator('.dk-comparison').first.wait_for()
        for width in [1440, 390, 320, 361, 375, 580, 581, 768, 1100]:
            page.set_viewport_size({"width": width, "height": 810})
            for tab in ['Notebook', 'Datasets', 'Chat']:
                if width<=720: button('Research views').click()
                button(tab).click()
                page.wait_for_url('**/#desk/' + tab.lower())
                assert page.locator('.dk-scroll').evaluate("e=>e.scrollWidth<=e.clientWidth+1"), (tab,width)
                assert page.locator('.dk-header').evaluate("e=>e.scrollWidth<=e.clientWidth+1"), (tab,width)
                expect(page.locator('.dk-header nav svg')).to_have_count(0)
                if width <= 940:
                    if width<=720: button('Research views').click()
                    expect(button(tab)).to_have_attribute('aria-current', 'page')
                    assert page.locator('.dk-header nav button').evaluate_all("""buttons =>
                        buttons.length === 3 && buttons.every(b => b.offsetHeight >= 44 &&
                        !b.querySelector('svg') && b.textContent.trim().length &&
                        b.scrollWidth <= b.clientWidth + 1)"""), (tab, width)
                    if width<=720: button('Research views').click()
                    if width <= 580 and tab == 'Chat':
                        assert page.locator('.dk-masthead').evaluate('''e => {
                            const label = e.querySelector('span')
                            const original = label.textContent
                            label.textContent = 'ICON investigation across several years'
                            const fits = e.offsetHeight <= 44 && e.scrollWidth <= e.clientWidth
                            label.textContent = original
                            return fits
                        }'''), width
                    if tab == 'Notebook':
                        page.locator('.dk-journal .dk-link').filter(has_text='R2 ·').click()
                        controls = page.get_by_role('group', name='View for R2')
                        expect(controls).to_be_visible()
                        assert controls.locator('button').evaluate_all("""buttons =>
                            buttons.length === 3 && buttons.every(b => !b.querySelector('svg') &&
                            b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth + 1 &&
                            getComputedStyle(b).textAlign === 'center')"""), width
                        assert button('Expand R2').bounding_box()['width'] >= 44
                        button('Table').click()
                        button('Expand R2').click()
                        dialog = page.locator('dialog.dk-expanded[open]')
                        expect(dialog.locator('table')).to_be_visible()
                        assert dialog.evaluate("d=>d.scrollWidth<=d.clientWidth+1"), width
                        button('Chart').click()
                        chart = dialog.get_by_role('slider')
                        chart.press('Home')
                        page.keyboard.press('Escape')
                        expect(button('Expand R2')).to_be_focused()
                        expect(page.locator('.dk-curve [role=slider]')).to_have_attribute('aria-valuenow','0')
                        button('Expand R2').click()
                        button('Method').click()
                        button('Close R2').click()
                        expect(dialog).to_have_count(0)
                        expect(button('Method')).to_have_attribute('aria-pressed', 'true')
                        button('Chart').click()
                        assert page.locator('.dk-curve .dk-link').evaluate(
                            "b => b.offsetHeight <= 48 && b.scrollWidth <= b.clientWidth + 1"), width
                    if tab == 'Chat':
                        assert page.get_by_label('Message Indra').evaluate("""e =>
                            e.offsetHeight <= 44 && e.scrollHeight <= e.clientHeight + 1"""), width
                        assert page.locator('.dk-comparison small').first.evaluate(
                            "e => e.offsetHeight <= parseFloat(getComputedStyle(e).lineHeight) + 1"), width
                        expect(button('Project sources')).not_to_be_visible()
                        button('Chat commands').click()
                        expect(button('Project sources')).to_be_visible()
                        assert button('Project sources').bounding_box()['height']>=44
                        page.keyboard.press('Escape')
                        button('More options').click()
                        assert button('Toggle terminal').bounding_box()['height']>=44
                        page.keyboard.press('Escape')
                        for name in ['Dictate message', 'Chat commands', 'Send', 'More options', 'Show sidebar']:
                            box = button(name).bounding_box()
                            assert box['width'] >= 44 and box['height'] >= 44, (width, name, box)
        button('Night theme').click()
        button('Paper theme').click()
        button('Notebook').click()
        page.locator('.dk-journal .dk-link').filter(has_text='R2 ·').click()
        page.get_by_label('Completed run').select_option('R1')
        expect(button('Expand R1')).to_be_visible()
        page.get_by_label('Completed run').select_option('R2')
        expect(button('Expand R2')).to_be_visible()
        page.get_by_label('Exploratory tolerance').fill('20')
        page.get_by_text("64 of 64 days within tolerance",exact=True).wait_for()
        page.get_by_label('Review note').fill('Inspect every date in a table.')
        page.get_by_label('Preferred view for this metric').select_option('TABLE')
        button('Save review').click()
        page.locator('.dk-table').wait_for()
        page.reload()
        page.locator('.dk-table').wait_for()
        assert len(query()['panelReviews'])==1
        assert 'ORX' not in page.locator('body').inner_text()
        button('Plugins').click()
        page.locator('summary').filter(has_text='ClimateClaw').click()
        page.get_by_text('The Freva client',exact=False).wait_for()
        button('Settings').click()
        button('Environment').click()
        page.get_by_text('Model and computation',exact=True).wait_for()
        button('Toggle terminal').click()
        page.get_by_label('Indra command').fill('brief')
        page.get_by_label('Indra command').press('Enter')
        page.locator('.dk-log pre').wait_for()
        button('Close terminal').click()
        button('Chat').click()
        if os.environ.get('INDRA_LIVE_TEST') == '1':
            page.get_by_label('Message Indra').fill('Show R2 as a table')
            page.get_by_label('Message Indra').press('Enter')
            page.locator('.dk-chat .dk-table').wait_for(timeout=125000)
            button('Settings').click()
            button('Watch new runs in this chat').click()
            button('Stop watching this chat').wait_for()
            button('Close panel').click()
            page.locator('[data-id=R3].dk-run-link').click()
            button('Approve').click()
            page.get_by_text('Queued',exact=True).or_(page.get_by_text('Running',exact=True)).or_(
                page.get_by_text('R3 · Threshold first',exact=True)).first.wait_for()
            page.close()
            for _ in range(130):
                turns = query()['turns']
                if any(j['automatic'] and j['state'] in ['COMPLETE','FAILED'] for j in turns):
                    break
                sleep(1)
            assert len(turns)==2 and turns[-1]['panel']['runId']=='R3',turns
            print('Closed-browser review',turns[-1])
            page=browser.new_page()
            page.goto(base)
            page.locator('.dk-welcome').wait_for()
            page.locator('.dk-chat-row[data-id=I1] button').first.click()
            page.get_by_text('New result · Watched run').wait_for()

            page.set_viewport_size({"width":390,"height":844})
            def send(message, count):
                field = page.get_by_label('Message Indra')
                field.fill(message)
                field.press('Enter')
                page.locator('.dk-reply:not([role=status])').nth(count-1).wait_for(timeout=125000)
                job = query()['turns'][-1]
                assert job['state']=='COMPLETE' and job['session'],job
                return job

            first = 'Remember the name Juniper. Reply briefly.'
            button('New chat').click()
            page.locator('.dk-welcome').wait_for()
            one = send(first, 1)
            url = page.url
            button('New chat').click()
            page.locator('.dk-welcome').wait_for()
            two = send('Remember the name Coconut. Reply briefly.', 1)
            assert one['session']!=two['session'] and one['threadId']!=two['threadId']
            page.reload()
            button('Show sidebar').click()
            button(first).click()
            page.wait_for_url(url)
            page.reload()
            page.locator('.dk-user').first.wait_for()
            resumed = send('Which name did I give you?', 2)
            assert resumed['session']==one['session']
            assert 'Coconut' not in page.locator('.dk-chat').inner_text()
            page.get_by_role('button',name='Give feedback').first.click()
            note = page.get_by_role('dialog',name='Product feedback')
            note.get_by_label('What worked or needs fixing?').fill('I liked the first reply.')
            button('Share feedback').click()
            note.get_by_text('Shared',exact=True).wait_for()
            button('Close feedback').click()
            button('New chat').click()
            button('Show sidebar').click()
            button('Feedback').click()
            button('Open reply').click()
            page.locator('.dk-highlight').wait_for()
            assert page.url.endswith('/'+one['threadId']+'/'+one['id'])
            print('Mobile chat, session reload and feedback passed')
        assert not errors, errors
        # Use a fresh browser context so prior mobile drawer state cannot carry over.
        page=browser.new_page(viewport={'width':1280,'height':800})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(base)
        page.get_by_role('button', name='New project', exact=True).click()
        page.get_by_label('Project name', exact=True).fill('Monsoon onset')
        page.locator('.dk-create button').click()
        expect(page.locator('.dk-switch b')).to_have_text('Monsoon onset', timeout=20000)
        expect(page.locator('.dk-chat-row')).to_have_count(0)
        page.get_by_role('button', name='Datasets',exact=True).click()
        datasets=page.locator('details').filter(has_text='Pin for this project')
        datasets.first.locator('summary').first.click()
        datasets.first.get_by_role('button',name='Pin for this project').click()
        expect(page.locator('.dk-pin')).to_have_count(1)
        page.reload()
        expect(page.locator('.dk-pin')).to_have_count(1)
        page.get_by_role('button', name='Daily brief', exact=True).click()
        expect(page.locator('.dk-brief-page h1')).to_have_text('Daily brief')
        page.get_by_role('button', name='New chat', exact=True).click()
        expect(page.get_by_role('heading',name='What shall we investigate?')).to_be_visible()
        assert not errors,errors
        print('Desk checks passed')
        browser.close()


with TemporaryDirectory() as directory:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=str(sock.getsockname()[1])
    server=subprocess.Popen(['node','service/server.mjs'], cwd=Path(__file__).resolve().parents[1],
        stdout=subprocess.PIPE,text=True,env={**os.environ,'INDRA_STORE':directory+'/demo.json','PORT':port})
    try:
        assert 'Indra listening' in server.stdout.readline()
        test_desk('http://127.0.0.1:'+port)
    finally:
        server.terminate()
        server.wait()
