#!/usr/bin/env bash
# 命令行构建（不用打开编辑器）。用法：bash tools/build.sh [web-mobile] [debug=true|false]
# 改编自 CoinExorcist/tools/build.sh，保留了它踩过的坑的处理。
# Cocos 命令行构建的退出码：0 成功；36 成功但有警告；其他为失败。
set -u
PLATFORM="${1:-web-mobile}"
DEBUG="${2:-true}"
PROJECT="$(cd "$(dirname "$0")/.." && pwd)"
# Windows：Cocos 不认 Git Bash 的 /d/... 路径，换成 D:/...
command -v cygpath >/dev/null 2>&1 && PROJECT="$(cygpath -m "$PROJECT")"
PY=python3
"$PY" -c "" >/dev/null 2>&1 || PY=python
SCENE="a137a7dc-edf9-4d21-bd1b-d8460c166c5e"
LOG="$PROJECT/temp/build-${PLATFORM}.log"
mkdir -p "$(dirname "$LOG")"

CREATOR="/c/ProgramData/cocos/editors/Creator/3.8.8/CocosCreator.exe"
[ -f "$CREATOR" ] || { echo "找不到 Cocos Creator 3.8.8：$CREATOR"; exit 1; }

# 3.8.8 的 CLI 只传 startScene 不够：scenes 为空时会构建出空包。这里生成一份带 scenes 的配置。
CFG="$PROJECT/temp/build-${PLATFORM}.json"
cat > "$CFG" <<EOF
{
  "platform": "${PLATFORM}",
  "debug": ${DEBUG},
  "outputName": "${PLATFORM}",
  "startScene": "${SCENE}",
  "scenes": [{ "url": "db://assets/scene/main.scene", "uuid": "${SCENE}" }]
}
EOF

"$CREATOR" --project "$PROJECT" --build "configPath=${CFG}" > "$LOG" 2>&1
CODE=$?
grep -E " - (warn|error):" "$LOG" | grep -v "THIS_IS_UNDEFINED" | cut -c1-400 | head -12
echo "build ${PLATFORM} exit=${CODE} log=${LOG}"
if [ $CODE -ne 0 ] && [ $CODE -ne 36 ]; then exit $CODE; fi

DIR="$PROJECT/build/${PLATFORM}"
# 空包检查：导入失败时构建也会"成功"，但 main 包里没有场景
if [ -f "$DIR/assets/main/config.json" ] && ! "$PY" -c "import json,sys;sys.exit(0 if json.load(open(sys.argv[1])).get('scenes') else 1)" "$DIR/assets/main/config.json"; then
  echo "错误：产物里没有场景（资源库导入失败）" >&2
  exit 1
fi

# 去掉 Cocos 启动 logo（engine splash-screen.ts：totalTime <= 0 直接跳过）
SETTINGS="$DIR/src/settings.json"
if [ -f "$SETTINGS" ]; then
  "$PY" - "$SETTINGS" <<'EOF'
import json, sys
p = sys.argv[1]
d = json.load(open(p))
sp = d.get('splashScreen')
if isinstance(sp, dict) and sp.get('totalTime', 1) > 0:
    sp['totalTime'] = 0
    json.dump(d, open(p, 'w'), indent=4, ensure_ascii=False)
    print('settings.json: splashScreen.totalTime -> 0')
EOF
fi

# 3.8.8 的 application.js 固定 showFPS=true，发布包关掉
APP_JS="$DIR/application.js"
if [ "$DEBUG" = "false" ] && [ -f "$APP_JS" ] && grep -q "this.showFPS = true" "$APP_JS"; then
  sed -i.bak-tmp 's/this.showFPS = true/this.showFPS = false/' "$APP_JS" && rm -f "$APP_JS.bak-tmp"
  echo "application.js: showFPS -> false"
fi

du -sh "$DIR" | awk '{print "包体: " $1}'
