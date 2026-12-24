#!/bin/bash
# box.sh <work dir> <neutral name> <claude state dir> <deps dir or -> -- command...
# Runs a command in its own mount namespace. It sees only /home/user/sim/<name>. No proxy variables, so no web access.
set -e
W=$1 N=$2 S=$3 D=$4; shift 5
export W N S D
mkdir -p "$S/projects"
printf "[user]\n\tname = dev\n\temail = dev@example.com\n[init]\n\tdefaultBranch = main\n" > "$S/gitconfig"
cp "$(dirname "$0")/hosts" "$(dirname "$0")/resolv.conf" "$S/"
exec unshare -m --propagation private bash -c '
set -e
mkdir -p /mnt/w /mnt/d /mnt/s
mount --bind "$W" /mnt/w
mount --bind "$S" /mnt/s
[ "$D" = - ] || mount --bind "$D" /mnt/d
mount -t tmpfs tmpfs /home/user
mount -t tmpfs tmpfs /tmp
[ -d /mnt/user-data ] && mount -t tmpfs tmpfs /mnt/user-data
mount --bind /mnt/s/hosts /etc/hosts
mount --bind /mnt/s/resolv.conf /etc/resolv.conf
touch /etc/simgit 2>/dev/null || true
mount --bind /mnt/s/gitconfig /etc/simgit
mount --bind /mnt/s/gitconfig /root/.gitconfig
mount --bind /mnt/s/projects /root/.claude/projects
for d in file-history sessions session-env shell-snapshots skills plugins; do [ -d /root/.claude/$d ] && mount -t tmpfs tmpfs /root/.claude/$d; done
mkdir -p "/home/user/sim/$N"
mount --bind /mnt/w "/home/user/sim/$N"
if [ "$D" != - ]; then mkdir -p "/home/user/sim/$N/node_modules"; mount --bind /mnt/d "/home/user/sim/$N/node_modules"; mount -o remount,ro,bind "/home/user/sim/$N/node_modules"; umount /mnt/d; fi
umount /mnt/w; umount /mnt/s
cd "/home/user/sim/$N"
exec env -i HOME=/root USER=root LANG=C.UTF-8 TERM=dumb PATH=/opt/simvenv/bin:/opt/claude-code/bin:/opt/node22/bin:/usr/local/bin:/usr/bin:/bin \
  GIT_CONFIG_GLOBAL=/etc/simgit GIT_CONFIG_NOSYSTEM=1 CLAUDE_CODE_DISABLE_AUTO_MEMORY=1 PYTHONDONTWRITEBYTECODE=1 GIT_AUTHOR_NAME=dev GIT_AUTHOR_EMAIL=dev@example.com GIT_COMMITTER_NAME=dev GIT_COMMITTER_EMAIL=dev@example.com "$@"
' box "$@"
