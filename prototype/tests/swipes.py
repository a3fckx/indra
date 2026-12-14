"""Exercise project decisions against a disposable database on a touch viewport."""
import json
import os
from pathlib import Path
import socket
import subprocess
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]


def test_inbox(base):
    def states():
        body = {'query': '{threads{hypotheses{tests{runs{id state decision{allowed}}}}}}'}
        request = Request(base+'/graphql', data=json.dumps(body).encode(), headers={'Content-Type':'application/json'})
        with urlopen(request) as response:
            threads = json.load(response)['data']['threads']
        return {r['id']:r for t in threads for h in t['hypotheses'] for test in h['tests'] for r in test['runs']}

    with sync_playwright() as session:
        browser=session.chromium.launch(channel='chrome')
        page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
        page.set_default_timeout(6000)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        touch=page.context.new_cdp_session(page)
        def click(name):
            page.get_by_role('button',name=name,exact=True).click()
        def card(id):
            return page.locator('.dk-swipe[data-id="'+id+'"]')
        def swipe(id,x,y=0,cancel=False,reverse=False):
            label=card(id).locator('p')
            label.scroll_into_view_if_needed()
            box=label.bounding_box()
            left,top=box['x']+box['width']/2,box['y']+box['height']/2
            def send(kind,scale):
                point={'x':left+x*scale,'y':top+y*scale,'id':0}
                touch.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[point] if kind in ('touchStart','touchMove') else []})
            send('touchStart',0)
            for n in range(1,7):
                send('touchMove',n/6)
            if reverse:
                send('touchMove',0.05)
            send('touchCancel' if cancel else 'touchEnd',1)
        page.goto(base)
        stack=page.locator('.dk-stack-toggle')
        items=page.locator('#dk-queue article')
        expect(items).to_have_count(1)
        stack.click()
        expect(items).to_have_count(6)
        assert page.locator('#dk-queue').evaluate('el=>el.scrollHeight>el.clientHeight')
        click('Show more')
        expect(items).to_have_count(7)
        stack.click()
        stack.click()
        assert page.locator('#dk-queue').evaluate('el=>el.scrollTop===0')
        first=items.first
        target=first.get_attribute('data-id')
        first.locator('.dk-stack-question').click()
        expect(page.locator('#reply-'+target)).to_be_visible()
        field=page.get_by_label('Message Indra')
        expect(field).to_have_value('What would change the estimate?')
        field.fill('Unsent notes')
        page.goto(base+'/#desk/chat/home')
        stack.click()
        items.first.locator('.dk-stack-question').click()
        expect(field).to_have_value('Unsent notes')
        page.goto(base+'/#desk/chat/new')
        page.locator('.dk-welcome').wait_for()
        click('More options')
        click('Tasks')
        expect(card('R4')).to_be_visible()
        swipe('R4',28)
        swipe('R4',130,cancel=True)
        swipe('R4',130,reverse=True)
        swipe('R4',20,-82)
        assert states()['R4']['decision'] is None
        swipe('R4',132)
        expect(card('R4')).to_have_count(0)
        assert states()['R4']['decision']['allowed']
        swipe('R5',-132)
        expect(card('R5')).to_have_count(0)
        declined=states()['R5']
        assert not declined['decision']['allowed'] and declined['state']=='CANCELLED'
        assert states()['R3']['decision'] is None
        click('Close panel')
        click('Show sidebar')
        click('Settings')
        page.get_by_label('Brief time').fill('07:15')
        click('Save schedule')
        expect(page.get_by_role('button',name='Saved',exact=True)).to_be_visible()
        click('Close panel')
        click('Your profile')
        page.get_by_label('Display name').fill('River')
        click('Save profile')
        expect(page.locator('.dk-person strong')).to_have_text('River')
        page.reload()
        click('Show sidebar')
        expect(page.locator('.dk-person strong')).to_have_text('River')
        click('Settings')
        expect(page.get_by_label('Brief time')).to_have_value('07:15')
        click('Environment')
        expect(page.get_by_text('Connected',exact=True)).to_be_visible()
        page.goto(base+'/#desk/chat/home')
        expect(page.locator('.dk-welcome')).to_be_visible()
        click('Show sidebar')
        click('Layer 0')
        expect(page.locator('#reply-A8')).to_have_count(0)
        click('Show 6 earlier messages')
        expect(page.locator('#reply-A8')).to_be_visible()
        page.reload()
        click('Show sidebar')
        click('Timeline')
        page.get_by_label('Filter by topic').select_option(label='Oceans')
        expect(page.locator('.dk-timeline details')).to_have_count(7)
        page.get_by_label('Search timeline').fill('Layer 0')
        expect(page.locator('.dk-timeline details')).to_have_count(1)
        page.locator('.dk-timeline summary').click()
        click('Original reply · A8')
        expect(page.locator('#reply-A8')).to_be_in_viewport()
        click('More options')
        click('Settings')
        click('Plugins and agents')
        click('Files')
        page.locator('summary').filter(has_text='indra-chat.md').click()
        click('Workflows')
        with page.expect_download() as download:
            click('Download workflow.md')
        assert '~~~indra' in download.value.path().read_text()
        assert not errors,errors
        browser.close()
        print('Swipe, cancellation, scheduling, profile and environment checks passed')


if __name__=='__main__':
    with TemporaryDirectory() as directory:
        store=directory+'/inbox.json'
        subprocess.run(['node','--input-type=module','-e',"""
          import {workspace} from './service/workspace.mjs'
          const db=workspace(process.argv[1],async job=>({
            text:job.request.startsWith('Layer ') ?
              'A settled answer.\\n[[resume: Oceans / '+job.request+' | A baseline. | -]]' :
              'The comparison is open.\\n[[resume: '+job.request+' | We need a baseline. | What would change the estimate?]]',
            session:crypto.randomUUID()
          }))
          for(const text of ['Rainfall','Snowfall','Temperature','Salinity','Winds','Clouds','Pressure']){
            db.root.askDesk({text,key:crypto.randomUUID()},{user:'Researcher'})
            await db.pump()
          }
          for (let i=0;i<7;i++) {
            db.root.askDesk({text:'Layer '+i,home:true,key:crypto.randomUUID()},{user:'Researcher'})
            await db.pump()
          }
          for (const runId of ['R1','R2'])db.root.replay({runId,key:crypto.randomUUID()})
          db.stop()
        """,store],cwd=root,check=True)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            port=str(sock.getsockname()[1])
        server=subprocess.Popen(['node','service/server.mjs'],cwd=root,stdout=subprocess.PIPE,text=True,env={**os.environ,'INDRA_STORE':store,'PORT':port})
        try:
            assert 'Indra listening' in server.stdout.readline()
            test_inbox('http://127.0.0.1:'+port)
        finally:
            server.terminate()
            server.wait()
