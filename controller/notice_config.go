package controller

import (
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
)

// NoticeBlock is one notice variant (pending review / restricted).
type NoticeBlock struct {
	Title       string   `json:"title"`
	Description string   `json:"description"`
	Steps       []string `json:"steps"`
	Footer      string   `json:"footer"`
	Note        string   `json:"note"`
}

// NoticeContact is someone users should ping in the group (admin / owner).
type NoticeContact struct {
	Name   string `json:"name"`
	Role   string `json:"role"`
	Avatar string `json:"avatar"`
	// Hidden keeps the contact's config (name/role/avatar) but hides it from the
	// dialog shown to users — handy when an admin is temporarily unavailable.
	Hidden bool `json:"hidden"`
}

// NoticeConfig drives the account-status banner dialog; editable from the admin console.
type NoticeConfig struct {
	Pending    NoticeBlock     `json:"pending"`
	Restricted NoticeBlock     `json:"restricted"`
	Contacts   []NoticeContact `json:"contacts"`
}

const noticeConfigKey = "fork_setting.notice_config"

func defaultNoticeConfig() NoticeConfig {
	return NoticeConfig{
		Pending: NoticeBlock{
			Title:       "账号待审核",
			Description: "账号已注册成功，需要管理员审核后才能调用模型。",
			Steps: []string{
				"扫描上方二维码加入微信群。",
				"把上面的用户名发群里，然后艾特管理员【IZ】或【鹤知鸣】，或者群主，方便找到你的账号。",
				"还需要把群昵称改成「昵称-用户名」或「昵称-用户名-ID」，方便后续核查异常调用情况等问题。",
			},
			Footer: "审核通过后这条提示会自动消失，全部模型可用。",
			Note:   "",
		},
		Restricted: NoticeBlock{
			Title:       "账号受限",
			Description: "系统检测到该账号使用异常，已临时限制为仅可使用免费模型。",
			Steps: []string{
				"扫描上方二维码加入微信群。",
				"把上面的用户名发群里，然后艾特管理员【IZ】或【鹤知鸣】，或者群主，方便找到你的账号。",
				"还需要把群昵称改成「昵称-用户名」或「昵称-用户名-ID」，方便后续核查异常调用情况等问题。",
			},
			Footer: "审核通过后这条提示会自动消失，全部模型可用。",
			Note:   "如果你认为这是误判，请向管理员说明接口用途，会重新核查。",
		},
		Contacts: []NoticeContact{
			{Name: "IZ", Role: "管理员", Avatar: "/api/contact-avatar/iz.jpg"},
			{Name: "鹤知鸣", Role: "管理员", Avatar: "/api/contact-avatar/hezhiming.jpg"},
			{Name: "群主", Role: "站长", Avatar: "/api/contact-avatar/owner.jpg"},
		},
	}
}

func loadNoticeConfig() NoticeConfig {
	cfg := defaultNoticeConfig()
	options, err := model.AllOption()
	if err != nil {
		return cfg
	}
	for _, opt := range options {
		if opt.Key != noticeConfigKey || strings.TrimSpace(opt.Value) == "" {
			continue
		}
		var parsed NoticeConfig
		if err := common.UnmarshalJsonStr(opt.Value, &parsed); err != nil {
			return cfg
		}
		// 兼容缺字段的情况
		if parsed.Pending.Title == "" {
			parsed.Pending = cfg.Pending
		}
		if parsed.Restricted.Title == "" {
			parsed.Restricted = cfg.Restricted
		}
		if len(parsed.Contacts) == 0 {
			parsed.Contacts = cfg.Contacts
		}
		return parsed
	}
	return cfg
}

// GetNoticeConfigPublic returns the notice config for the banner (no auth).
// Contacts the admin hid are stripped here so users never even receive them.
func GetNoticeConfigPublic(c *gin.Context) {
	cfg := loadNoticeConfig()
	visible := make([]NoticeContact, 0, len(cfg.Contacts))
	for _, contact := range cfg.Contacts {
		if !contact.Hidden {
			visible = append(visible, contact)
		}
	}
	cfg.Contacts = visible
	c.JSON(http.StatusOK, gin.H{"success": true, "data": cfg})
}

// GetNoticeConfigAdmin returns the notice config for editing.
func GetNoticeConfigAdmin(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"success": true, "data": loadNoticeConfig()})
}

// UpdateNoticeConfig saves the notice config (admin).
func UpdateNoticeConfig(c *gin.Context) {
	var req NoticeConfig
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorI18n(c, i18n.MsgInvalidParams)
		return
	}
	if len(req.Contacts) > 4 {
		req.Contacts = req.Contacts[:4]
	}
	raw, err := common.Marshal(req)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if err := model.UpdateOption(noticeConfigKey, string(raw)); err != nil {
		common.ApiError(c, err)
		return
	}
	recordManageAuditFor(c, 0, "site.notice_config", map[string]interface{}{})
	c.JSON(http.StatusOK, gin.H{"success": true, "message": ""})
}

// contactAvatarDirs maps to the mounted data volume (docker: /app/data, dev: ./data).
func contactAvatarDirs() []string {
	return []string{"/app/data/uploads/contacts", "./data/uploads/contacts"}
}

var contactAvatarExts = []string{".png", ".jpg", ".jpeg", ".webp"}

// sanitizeContactAvatarSlot keeps the file name safe: ascii letters, digits, dash,
// underscore and CJK; everything else is dropped.
func sanitizeContactAvatarSlot(raw string) string {
	var b strings.Builder
	for _, r := range strings.TrimSpace(raw) {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9':
			b.WriteRune(r)
		case r == '-' || r == '_':
			b.WriteRune(r)
		case r >= 0x4e00 && r <= 0x9fa5:
			b.WriteRune(r)
		}
	}
	slot := b.String()
	if slot == "" {
		slot = "contact"
	}
	if letters := []rune(slot); len(letters) > 24 {
		slot = string(letters[:24])
	}
	return slot
}

func writableContactAvatarDir() (string, error) {
	var lastErr error
	for _, dir := range contactAvatarDirs() {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			lastErr = err
			continue
		}
		probe := filepath.Join(dir, ".write_probe")
		f, err := os.Create(probe)
		if err != nil {
			lastErr = err
			continue
		}
		_ = f.Close()
		_ = os.Remove(probe)
		return dir, nil
	}
	if lastErr == nil {
		lastErr = fmt.Errorf("no writable directory")
	}
	return "", lastErr
}

// removeContactAvatarFile deletes a previously uploaded avatar given its public URL.
// Only files inside the contacts directory are touched.
func removeContactAvatarFile(avatarURL string) {
	avatarURL = strings.TrimSpace(avatarURL)
	if avatarURL == "" {
		return
	}
	if idx := strings.Index(avatarURL, "?"); idx >= 0 {
		avatarURL = avatarURL[:idx]
	}
	name := filepath.Base(avatarURL)
	if unescaped, err := url.PathUnescape(name); err == nil {
		name = unescaped
	}
	if name == "" || name == "." || name == ".." {
		return
	}
	for _, dir := range contactAvatarDirs() {
		p := filepath.Join(dir, name)
		if info, err := os.Stat(p); err == nil && !info.IsDir() {
			_ = os.Remove(p)
		}
	}
}

// UploadContactAvatar lets an admin replace one contact avatar (multipart form
// fields: file, slot = which contact, old = previous avatar URL to clean up).
func UploadContactAvatar(c *gin.Context) {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		common.ApiErrorMsg(c, "请选择要上传的图片文件")
		return
	}
	if fileHeader.Size > 2*1024*1024 {
		common.ApiErrorMsg(c, "图片大小不能超过 2MB")
		return
	}

	ext := strings.ToLower(filepath.Ext(fileHeader.Filename))
	valid := false
	for _, allowed := range contactAvatarExts {
		if ext == allowed {
			valid = true
			break
		}
	}
	if !valid {
		common.ApiErrorMsg(c, "仅支持 png / jpg / webp 格式的图片")
		return
	}

	dir, err := writableContactAvatarDir()
	if err != nil {
		common.ApiErrorMsg(c, "服务器存储目录不可写："+err.Error())
		return
	}

	slot := sanitizeContactAvatarSlot(c.PostForm("slot"))

	// Drop the previous avatar of this slot plus any older upload for the same slot.
	removeContactAvatarFile(c.PostForm("old"))
	if matches, globErr := filepath.Glob(filepath.Join(dir, slot+"-*")); globErr == nil {
		for _, m := range matches {
			_ = os.Remove(m)
		}
	}

	name := fmt.Sprintf("%s-%d%s", slot, time.Now().UnixMilli(), ext)
	if err := c.SaveUploadedFile(fileHeader, filepath.Join(dir, name)); err != nil {
		common.ApiErrorMsg(c, "保存图片失败："+err.Error())
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "",
		"data": gin.H{
			"url":  "/api/contact-avatar/" + url.PathEscape(name),
			"name": name,
		},
	})
}

// GetContactAvatar serves contact avatars stored under the data volume.
func GetContactAvatar(c *gin.Context) {
	name := filepath.Base(c.Param("file"))
	if name == "" || name == "." || name == ".." {
		c.Status(http.StatusNotFound)
		return
	}
	for _, dir := range contactAvatarDirs() {
		p := filepath.Join(dir, name)
		if info, err := os.Stat(p); err == nil && !info.IsDir() {
			c.Header("Cache-Control", "public, max-age=3600")
			c.File(p)
			return
		}
	}
	c.Status(http.StatusNotFound)
}
