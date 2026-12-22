// Virtual mouse and keyboard for Wayland desktops. Reads short commands on stdin:
//   m X Y      move, 0..65535 across the whole desktop
//   b CODE V   mouse button (272 left, 273 right, 274 middle), V 1 down 0 up
//   k CODE V   key, Linux key code
//   w DY DX    wheel steps
#include <errno.h>
#include <fcntl.h>
#include <linux/uinput.h>
#include <stdio.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>
static int fd;
static int emit(int t, int c, int v) { struct input_event e; memset(&e, 0, sizeof e); e.type = t; e.code = c; e.value = v; return write(fd, &e, sizeof e) == sizeof e ? 0 : -1; }
static int axis(int code) { struct uinput_abs_setup a; memset(&a, 0, sizeof a); a.code = code; a.absinfo.maximum = 65535; return ioctl(fd, UI_ABS_SETUP, &a); }
int main(void) {
  fd = open("/dev/uinput", O_WRONLY | O_NONBLOCK);
  if (fd < 0) { printf("error %s\n", strerror(errno)); return 2; }
  ioctl(fd, UI_SET_EVBIT, EV_SYN); ioctl(fd, UI_SET_EVBIT, EV_KEY); ioctl(fd, UI_SET_EVBIT, EV_ABS); ioctl(fd, UI_SET_EVBIT, EV_REL);
  for (int k = 1; k < 249; k++) ioctl(fd, UI_SET_KEYBIT, k);
  ioctl(fd, UI_SET_KEYBIT, BTN_LEFT); ioctl(fd, UI_SET_KEYBIT, BTN_RIGHT); ioctl(fd, UI_SET_KEYBIT, BTN_MIDDLE);
  ioctl(fd, UI_SET_ABSBIT, ABS_X); ioctl(fd, UI_SET_ABSBIT, ABS_Y);
  ioctl(fd, UI_SET_RELBIT, REL_WHEEL); ioctl(fd, UI_SET_RELBIT, REL_HWHEEL);
  struct uinput_setup u; memset(&u, 0, sizeof u); u.id.bustype = BUS_USB; u.id.vendor = 0x1209; u.id.product = 0x4a56; strcpy(u.name, "Jarvis virtual input");
  if (axis(ABS_X) || axis(ABS_Y) || ioctl(fd, UI_DEV_SETUP, &u) || ioctl(fd, UI_DEV_CREATE)) { printf("error %s\n", strerror(errno)); return 3; }
  usleep(400000);  // desktops need a moment to notice a new device
  printf("ready\n"); fflush(stdout);
  char line[64]; int a, b, r = 0;
  while (fgets(line, sizeof line, stdin)) {
    if (sscanf(line, "m %d %d", &a, &b) == 2) { r = emit(EV_ABS, ABS_X, a) | emit(EV_ABS, ABS_Y, b); }
    else if (sscanf(line, "b %d %d", &a, &b) == 2 || sscanf(line, "k %d %d", &a, &b) == 2) r = emit(EV_KEY, a, b);
    else if (sscanf(line, "w %d %d", &a, &b) == 2) { if (a) r = emit(EV_REL, REL_WHEEL, a); if (b) r |= emit(EV_REL, REL_HWHEEL, b); }
    else continue;
    r |= emit(EV_SYN, SYN_REPORT, 0);
    printf(r ? "error write\n" : "ok\n"); fflush(stdout); usleep(6000);
  }
  for (int k = 1; k < 249; k++) emit(EV_KEY, k, 0);
  emit(EV_SYN, SYN_REPORT, 0); ioctl(fd, UI_DEV_DESTROY); return 0;
}
