#!/bin/sh
# синтаксис вбудованого скрипта
python3 -I -c "
s=open('${1:-/home/claude/pidkhid/index.html}',encoding='utf-8').read()
open('/home/claude/build/app.js','w',encoding='utf-8').write(s[s.index('<script>')+8:s.rindex('</script>')])
"
node --check /home/claude/build/app.js && echo SYNTAX_OK
