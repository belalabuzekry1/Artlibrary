/* =========================================================
   ARTLIBRARY - community pages (upload / portfolio / creation).
   ========================================================= */

(function () {
    "use strict";

    function postJson(path, payload) {
        return fetch(path, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        }).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (data) {
                return { status: r.status, data: data };
            });
        });
    }

    function showError(el, message) {
        if (!el) return;
        el.textContent = message;
        el.hidden = false;
    }

    /* ---------- upload page ---------- */
    (function () {
        var form = document.getElementById("upload-form");
        if (!form) return;
        var loading = document.getElementById("upload-loading");
        var card = document.getElementById("upload-card");
        var image = null; // {dataUrl, width, height}

        /* AI model: dropdown list + free text */
        var IMAGE_MODELS = ["Midjourney", "DALL-E / ChatGPT", "Gemini (Nano Banana)", "Stable Diffusion", "Flux", "Ideogram", "Leonardo AI", "Adobe Firefly", "Recraft", "Runway", "Instinct"];
        var VIDEO_MODELS = ["Veo (Google)", "Sora (OpenAI)", "Kling", "Runway", "Pika", "Hailuo (MiniMax)", "Luma Dream Machine", "Wan", "Seedance", "Hunyuan Video", "PixVerse", "Vidu", "Higgsfield", "Midjourney Video", "Grok Imagine", "Adobe Firefly Video"];
        var mediaType = "image";
        var videoInfo = null; // last checked link
        var MODEL_OPTIONS = IMAGE_MODELS;
        var combo = document.getElementById("model-combo");
        if (combo) {
            var modelInput = combo.querySelector("input[name=model]");
            var modelToggle = document.getElementById("model-toggle");
            var listbox = document.getElementById("model-listbox");
            var renderModelList = function () {
                var f = (modelInput.value || "").trim().toLowerCase();
                listbox.textContent = "";
                MODEL_OPTIONS.filter(function (m) { return !f || m.toLowerCase().indexOf(f) > -1; }).forEach(function (m) {
                    var b = document.createElement("button");
                    b.type = "button";
                    b.className = "combo-option";
                    b.textContent = m;
                    b.addEventListener("click", function () { modelInput.value = m; listbox.hidden = true; modelInput.focus(); });
                    listbox.appendChild(b);
                });
                if (!listbox.children.length) {
                    var em = document.createElement("div");
                    em.className = "combo-empty";
                    em.textContent = "No match - your custom model name will be used";
                    listbox.appendChild(em);
                }
            };
            modelToggle.addEventListener("click", function (e) { e.preventDefault(); if (listbox.hidden) { renderModelList(); listbox.hidden = false; } else { listbox.hidden = true; } });
            modelInput.addEventListener("focus", function () { renderModelList(); listbox.hidden = false; });
            modelInput.addEventListener("input", function () { renderModelList(); listbox.hidden = false; });
            modelInput.addEventListener("keydown", function (e) {
                if (e.key === "Escape") listbox.hidden = true;
                if (e.key === "Enter") { e.preventDefault(); listbox.hidden = true; }
            });
            document.addEventListener("click", function (e) { if (!combo.contains(e.target)) listbox.hidden = true; });
        }

        /* Tags as chips: Enter or comma adds one */
        var chipsWrap = document.getElementById("tags-chips");
        var tagsField = document.getElementById("tags-field");
        var tagChips = [];
        var renderChips = function () {
            if (!chipsWrap) return;
            Array.prototype.slice.call(chipsWrap.querySelectorAll(".tag-chip")).forEach(function (n) { n.remove(); });
            tagChips.forEach(function (t, i) {
                var chip = document.createElement("span");
                chip.className = "tag-chip";
                chip.appendChild(document.createTextNode(t));
                var x = document.createElement("button");
                x.type = "button";
                x.className = "tag-chip-x";
                x.setAttribute("aria-label", "Remove tag " + t);
                x.textContent = "\u00D7";
                x.addEventListener("click", function () { tagChips.splice(i, 1); renderChips(); });
                chip.appendChild(x);
                chipsWrap.insertBefore(chip, tagsField);
            });
        };
        var addTag = function (raw) {
            var t = (raw || "").trim().replace(/,+$/, "").trim();
            if (t && tagChips.indexOf(t) === -1 && tagChips.length < 10) { tagChips.push(t); renderChips(); }
        };
        if (tagsField) {
            tagsField.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagsField.value); tagsField.value = ""; }
                else if (e.key === "Backspace" && !tagsField.value && tagChips.length) { tagChips.pop(); renderChips(); }
            });
            tagsField.addEventListener("blur", function () { addTag(tagsField.value); tagsField.value = ""; });
        }

        fetch("api/me", { credentials: "same-origin" }).then(function (r) {
            if (!r.ok) { window.location.href = "login.html"; return null; }
            return r.json();
        }).then(function (data) {
            if (!data || !data.user) return;
            if (!data.user.email_verified) {
                loading.textContent = "Confirm your email before uploading. Open your account page to resend the confirmation email.";
                return;
            }
            fetch("api/my/projects", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (p) {
                var select = document.getElementById("upload-project");
                (p.projects || []).forEach(function (proj) {
                    var opt = document.createElement("option");
                    opt.value = proj.id;
                    opt.textContent = proj.title;
                    select.appendChild(opt);
                });
            });
            loading.hidden = true;
            card.hidden = false;
        }).catch(function () {
            loading.textContent = "Could not load. Please refresh the page.";
        });

        document.getElementById("upload-pick").addEventListener("click", function () {
            document.getElementById("upload-input").click();
        });
        document.getElementById("upload-input").addEventListener("change", function (e) {
            var file = e.target.files && e.target.files[0];
            if (!file) return;
            if (!/^image\//.test(file.type)) {
                showError(document.getElementById("upload-error"), "Please choose an image file.");
                return;
            }
            var reader = new FileReader();
            reader.onload = function () {
                var img = new Image();
                img.onload = function () {
                    var maxSide = 2048;
                    var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                    var w = Math.round(img.width * scale);
                    var h = Math.round(img.height * scale);
                    var canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
                    var dataUrl = canvas.toDataURL("image/webp", 0.9);
                    if (!dataUrl || dataUrl.indexOf("data:image/webp") !== 0) {
                        showError(document.getElementById("upload-error"), "Your browser could not convert the image. Try a Chrome-based browser.");
                        return;
                    }
                    image = { dataUrl: dataUrl, width: w, height: h };
                    var preview = document.getElementById("upload-preview");
                    preview.src = dataUrl;
                    preview.hidden = false;
                    document.getElementById("upload-image-note").textContent =
                        "Ready: " + w + "x" + h + ", " + Math.round(dataUrl.length / 1370) + " KB as WebP.";
                };
                img.onerror = function () {
                    showError(document.getElementById("upload-error"), "That image could not be read. Try another one.");
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
            e.target.value = "";
        });

        /* Image or video choice */
        var typeChoice = document.getElementById("type-choice");
        var videoFields = document.getElementById("video-fields");
        var imageRow = document.getElementById("image-row");
        var publicCheck = document.getElementById("public-check");
        var videoUrlInput = document.getElementById("video-url");
        var previewBox = document.getElementById("video-preview");
        var videoErr = document.getElementById("video-error");
        function setType(t) {
            mediaType = t;
            MODEL_OPTIONS = t === "video" ? VIDEO_MODELS : IMAGE_MODELS;
            if (form.elements.model) form.elements.model.value = "";
            Array.prototype.forEach.call(typeChoice.querySelectorAll(".type-option"), function (b) {
                var on = b.dataset.type === t;
                b.classList.toggle("is-active", on);
                b.setAttribute("aria-selected", on ? "true" : "false");
            });
            videoFields.hidden = t !== "video";
            publicCheck.hidden = t !== "video";
            document.getElementById("howto-wrap").hidden = t !== "video";
            imageRow.hidden = t === "video";
            document.getElementById("upload-error").hidden = true;
            form.querySelector("button[type=submit]").textContent = t === "video" ? "Publish video" : "Publish artwork";
            var h = document.querySelector("#upload-card h1");
            if (h) h.textContent = t === "video" ? "Share your video prompt" : "Share your artwork";
            var sub = document.querySelector("#upload-card h1 + p");
            if (sub) sub.textContent = t === "video" ? "Add a link to your AI video with the prompt behind it. It appears on your public portfolio." : "Upload an AI image with the prompt behind it. It appears on your public portfolio.";
        }
        if (typeChoice) typeChoice.addEventListener("click", function (e) {
            var b = e.target.closest(".type-option");
            if (b) setType(b.dataset.type);
        });
        /* optional materials: small reference images + soundtrack links */
        var matImages = []; // data URLs (webp)
        var matImagesBox = document.getElementById("mat-images");
        var matSoundsBox = document.getElementById("mat-sounds");
        function renderMatImages() {
            matImagesBox.textContent = "";
            matImages.forEach(function (d, i) {
                var w = document.createElement("span");
                w.className = "mat-thumb";
                var im = document.createElement("img");
                im.src = d; im.alt = "Reference image " + (i + 1);
                var x = document.createElement("button");
                x.type = "button"; x.textContent = "\u00D7"; x.setAttribute("aria-label", "Remove image");
                x.addEventListener("click", function () { matImages.splice(i, 1); renderMatImages(); });
                w.appendChild(im); w.appendChild(x);
                matImagesBox.appendChild(w);
            });
            document.getElementById("mat-pick").hidden = matImages.length >= 3;
        }
        function shrinkImage(file) {
            return new Promise(function (resolve) {
                if (!/^image\//.test(file.type)) { resolve(null); return; }
                var reader = new FileReader();
                reader.onload = function () {
                    var img = new Image();
                    img.onload = function () {
                        var max = 900, w = img.width, h = img.height;
                        if (w > max || h > max) { var r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
                        var c = document.createElement("canvas"); c.width = w; c.height = h;
                        c.getContext("2d").drawImage(img, 0, 0, w, h);
                        var q = 0.72, out = c.toDataURL("image/webp", q);
                        while (out.length > 300000 && q > 0.35) { q -= 0.1; out = c.toDataURL("image/webp", q); }
                        resolve(out.indexOf("data:image/webp") === 0 && out.length <= 330000 ? out : null);
                    };
                    img.onerror = function () { resolve(null); };
                    img.src = reader.result;
                };
                reader.onerror = function () { resolve(null); };
                reader.readAsDataURL(file);
            });
        }
        document.getElementById("mat-pick").addEventListener("click", function () { document.getElementById("mat-input").click(); });
        document.getElementById("mat-input").addEventListener("change", function (e) {
            var files = Array.prototype.slice.call(e.target.files || [], 0, 3 - matImages.length);
            e.target.value = "";
            Promise.all(files.map(shrinkImage)).then(function (outs) {
                var bad = false;
                outs.forEach(function (o) { if (o && matImages.length < 3) matImages.push(o); else bad = true; });
                renderMatImages();
                if (bad) showError(document.getElementById("video-error"), "One image could not be used. Try a smaller one.");
            });
        });
        function addSoundRow() {
            if (matSoundsBox.children.length >= 3) return;
            var row = document.createElement("div");
            row.className = "mat-sound-row";
            var label = document.createElement("input");
            label.type = "text"; label.maxLength = 60; label.placeholder = "Track name (optional)";
            var url = document.createElement("input");
            url.type = "url"; url.maxLength = 400; url.placeholder = "https://... link to the track";
            var x = document.createElement("button");
            x.type = "button"; x.textContent = "\u00D7"; x.setAttribute("aria-label", "Remove soundtrack");
            x.addEventListener("click", function () { row.remove(); document.getElementById("mat-sound-add").hidden = false; });
            row.appendChild(label); row.appendChild(url); row.appendChild(x);
            matSoundsBox.appendChild(row);
            document.getElementById("mat-sound-add").hidden = matSoundsBox.children.length >= 3;
        }
        document.getElementById("mat-sound-add").addEventListener("click", addSoundRow);
        function collectSounds() {
            return Array.prototype.map.call(matSoundsBox.children, function (r) {
                var ins = r.querySelectorAll("input");
                return { label: ins[0].value.trim(), url: ins[1].value.trim() };
            }).filter(function (t) { return t.url; });
        }

        var lastChecked = "";
        function checkLink() {
            var v = (videoUrlInput.value || "").trim();
            if (!v || v === lastChecked) return;
            lastChecked = v;
            videoErr.hidden = true;
            previewBox.hidden = true;
            previewBox.textContent = "Checking the link...";
            previewBox.hidden = false;
            postJson("api/video-preview", { videoUrl: v }).then(function (res) {
                if (res.status < 200 || res.status >= 300) {
                    previewBox.hidden = true;
                    showError(videoErr, res.data.error || "Could not check that link.");
                    return;
                }
                var d = res.data;
                previewBox.textContent = "";
                var frame = document.createElement("iframe");
                frame.src = d.embed;
                frame.loading = "lazy";
                frame.allow = "encrypted-media; picture-in-picture; fullscreen";
                frame.setAttribute("allowfullscreen", "");
                frame.referrerPolicy = "strict-origin-when-cross-origin";
                frame.className = "video-frame video-frame-" + d.platform;
                previewBox.appendChild(frame);
                var note = document.createElement("p");
                note.className = "auth-note";
                note.textContent = d.verified
                    ? "Link checked. This is how your video will look."
                    : "We cannot confirm this " + d.platform + " video automatically. If the preview above does not play, check that the video is public.";
                previewBox.appendChild(note);
                previewBox.hidden = false;
            }).catch(function () {
                previewBox.hidden = true;
                showError(videoErr, "Could not check the link. Try again.");
            });
        }
        if (videoUrlInput) {
            videoUrlInput.addEventListener("change", checkLink);
            videoUrlInput.addEventListener("paste", function () { setTimeout(checkLink, 50); });
        }

        form.addEventListener("submit", function (e) {
            e.preventDefault();
            var errorEl = document.getElementById("upload-error");
            errorEl.hidden = true;
            if (mediaType === "image" && !image) { showError(errorEl, "Choose an image first."); return; }
            if (mediaType === "video" && !(form.elements.videoUrl.value || "").trim()) { showError(errorEl, "Paste the video link first."); return; }
            if (!form.elements.confirmOwnership.checked) { showError(errorEl, "Please confirm the work is yours and made with AI."); return; }
            if (mediaType === "video" && !form.elements.confirmPublic.checked) { showError(errorEl, "Please confirm the video will stay public."); return; }
            addTag(tagsField ? tagsField.value : "");
            var tags = tagChips.slice(0, 10);
            var button = form.querySelector("button[type=submit]");
            button.disabled = true;
            button.textContent = "Publishing...";
            var payload = {
                title: (form.elements.title.value || "").trim(),
                prompt: form.elements.prompt.value || "",
                model: (form.elements.model.value || "").trim(),
                tags: tags,
                editableHint: form.elements.editableHint.value || "",
                projectId: form.elements.projectId.value || "",
                confirmOwnership: true,
            };
            if (mediaType === "video") {
                payload.mediaType = "video";
                payload.videoUrl = (form.elements.videoUrl.value || "").trim();
                payload.confirmPublic = true;
                payload.howTo = form.elements.howTo.value || "";
                payload.materialImages = matImages;
                payload.soundtracks = collectSounds();
                if (payload.soundtracks.some(function (t) { return t.url.indexOf("https://") !== 0; })) {
                    showError(errorEl, "Soundtrack links must start with https://");
                    button.disabled = false; button.textContent = "Publish video";
                    return;
                }
            } else {
                payload.image = image.dataUrl;
                payload.width = image.width;
                payload.height = image.height;
            }
            postJson("api/artworks", payload).then(function (res) {
                if (res.status >= 200 && res.status < 300) {
                    card.hidden = true;
                    document.getElementById("upload-done").hidden = false;
                    document.getElementById("upload-view").href = "creation.html?id=" + res.data.artwork.id;
                    return;
                }
                showError(errorEl, res.data.error || "Could not publish. Please try again.");
                button.disabled = false;
                button.textContent = mediaType === "video" ? "Publish video" : "Publish artwork";
            }).catch(function () {
                showError(errorEl, "Could not reach the server. Check your connection and try again.");
                button.disabled = false;
                button.textContent = mediaType === "video" ? "Publish video" : "Publish artwork";
            });
        });

        fetch("api/me", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
            if (data && data.user) {
                var link = document.getElementById("upload-portfolio");
                if (link) link.href = "/" + data.user.handle;
            }
        });
    })();

    /* ---------- portfolio page ---------- */
    (function () {
        var grid = document.getElementById("portfolio-grid");
        if (!grid) return;
        var handle = (window.location.pathname.match(/^\/([a-z0-9_-]{3,24})\/?$/) || [])[1] ||
            new URLSearchParams(window.location.search).get("u") || "";
        fetch("api/u/" + handle, { credentials: "same-origin" }).then(function (r) {
            if (!r.ok) throw new Error("missing");
            return r.json();
        }).then(function (data) {
            var u = data.user;
            // The upload button is only for the owner looking at their own portfolio.
            fetch("api/me", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (me) {
                if (me && me.user && me.user.handle.toLowerCase() === u.handle.toLowerCase()) {
                    document.getElementById("portfolio-upload").hidden = false;
                }
            }).catch(function () { /* visitor view */ });
            document.title = u.name + " (" + u.handle + ") | ArtLibrary";
            document.getElementById("portfolio-name").textContent = u.name;
            document.getElementById("portfolio-handle").textContent = "artlibrary.ai/" + u.handle;
            document.getElementById("portfolio-bio").textContent = u.bio || "";
            document.getElementById("portfolio-since").textContent = u.member_since ? "Member since " + u.member_since : "";
            var avatar = document.getElementById("portfolio-avatar");
            var fallback = document.getElementById("portfolio-avatar-fallback");
            if (u.avatar) {
                avatar.src = u.avatar;
                avatar.hidden = false;
                fallback.hidden = true;
            } else {
                fallback.textContent = (u.name.charAt(0) || "?").toUpperCase();
            }
            var projectsWrap = document.getElementById("portfolio-projects");
            (data.projects || []).forEach(function (p) {
                if (!p.artworks.length) return;
                var section = document.createElement("div");
                section.className = "portfolio-project";
                var head = document.createElement("h2");
                head.className = "portfolio-section-title";
                head.textContent = p.title + " (" + p.count + ")";
                section.appendChild(head);
                var pgrid = document.createElement("div");
                pgrid.className = "gallery-grid";
                p.artworks.forEach(function (a) { pgrid.appendChild(artworkCard(a)); });
                section.appendChild(pgrid);
                projectsWrap.appendChild(section);
            });
            (data.artworks || []).forEach(function (a) { grid.appendChild(artworkCard(a)); });
            var hasLoose = (data.artworks || []).length > 0;
            document.getElementById("portfolio-artworks-title").hidden = !hasLoose || !(data.projects || []).some(function (p) { return p.artworks.length; });
            var total = (data.artworks || []).length + (data.projects || []).reduce(function (n, p) { return n + p.artworks.length; }, 0);
            document.getElementById("portfolio-empty").hidden = total > 0;
            document.getElementById("portfolio-loading").hidden = true;
            document.getElementById("portfolio-card").hidden = false;
        }).catch(function () {
            document.getElementById("portfolio-loading").hidden = true;
            document.getElementById("portfolio-missing").hidden = false;
        });

        function artworkCard(a) {
            var link = document.createElement("a");
            link.className = "gallery-card";
            link.href = "creation.html?id=" + a.id;
            var img = window.ArtMedia ? window.ArtMedia.thumb(a) : document.createElement("img");
            if (!window.ArtMedia) { img.src = a.image; img.alt = a.title; img.loading = "lazy"; }
            var label = document.createElement("span");
            label.className = "gallery-card-title";
            label.textContent = a.title;
            var stats = document.createElement("span");
            stats.className = "gallery-card-stats";
            var eyeIco = (window.ArtStats && window.ArtStats.EYE_ICON) || "\uD83D\uDC41";
            var saveIco = (window.ArtStats && window.ArtStats.SAVE_ICON) || "\uD83D\uDD16";
            stats.innerHTML = "\u2665 " + (a.likes || 0) + " \u00B7 " + saveIco + " " + (a.saves || 0) + " \u00B7 " + eyeIco + " " + (a.views || 0);
            link.appendChild(img);
            link.appendChild(stats);
            link.appendChild(label);
            return link;
        }
    })();

    /* ---------- creation (artwork detail) page ---------- */
    (function () {
        var card = document.getElementById("creation-card");
        if (!card) return;
        var id = new URLSearchParams(window.location.search).get("id") || "";
        function showHowto(a) {
            var hb = document.getElementById("creation-howto");
            if (!hb) return;
            document.getElementById("creation-howto-text").textContent = a.howto || "";
            hb.hidden = !(a.media_type === "video" && a.howto);
        }
        fetch("api/artwork/" + id, { credentials: "same-origin" }).then(function (r) {
            if (!r.ok) throw new Error("missing");
            return r.json();
        }).then(function (data) {
            var a = data.artwork;
            var owner = data.owner;
            document.title = a.title + " | ArtLibrary";
            if (a.media_type === "video" && a.video && a.video.embed) {
                var wrap = document.querySelector(".creation-image-wrap");
                wrap.textContent = "";
                var frame = document.createElement("iframe");
                frame.src = a.video.embed;
                frame.allow = "encrypted-media; picture-in-picture; fullscreen";
                frame.setAttribute("allowfullscreen", "");
                frame.referrerPolicy = "strict-origin-when-cross-origin";
                frame.title = a.title;
                frame.className = "video-frame video-frame-" + a.video.platform;
                wrap.appendChild(frame);
                var open = document.createElement("p");
                open.className = "auth-note video-open";
                var link = document.createElement("a");
                link.href = a.video.url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.textContent = "Not playing? Watch on " + a.video.platform.charAt(0).toUpperCase() + a.video.platform.slice(1);
                open.appendChild(link);
                wrap.appendChild(open);
                var delBtn = document.getElementById("creation-delete");
                if (delBtn) delBtn.textContent = "Delete video";
            } else {
                document.getElementById("creation-image").src = a.image;
                document.getElementById("creation-image").alt = a.title;
            }
            document.getElementById("creation-title").textContent = a.title;
            var ownerLink = document.getElementById("creation-owner");
            ownerLink.textContent = owner.name;
            ownerLink.href = "/" + owner.handle;
            document.getElementById("creation-views").textContent = a.views + (a.views === 1 ? " view" : " views");
            document.getElementById("creation-model").textContent = a.model ? "Made with " + a.model : "";
            var catChip = document.getElementById("creation-category");
            if (catChip && a.category) { catChip.textContent = a.category; catChip.hidden = false; }
            var tagsWrap = document.getElementById("creation-tags");
            (a.tags || []).forEach(function (t) {
                var tag = document.createElement("span");
                tag.className = "creation-tag";
                tag.textContent = t;
                tagsWrap.appendChild(tag);
            });
            document.getElementById("creation-prompt").textContent = a.prompt;
            if (window.ArtReactions) {
                var copyBtn = document.getElementById("creation-copy");
                copyBtn.parentNode.insertBefore(window.ArtReactions.build(a.id), copyBtn);
            }
            showHowto(a);
            if (a.materials) {
                var mbox = document.getElementById("creation-materials");
                var mlist = document.getElementById("creation-materials-list");
                (a.materials.images || []).forEach(function (src) {
                    var l = document.createElement("a");
                    l.href = src; l.target = "_blank"; l.rel = "noopener";
                    var im = document.createElement("img");
                    im.src = src; im.alt = "Reference image"; im.loading = "lazy"; im.className = "mat-ref";
                    l.appendChild(im); mlist.appendChild(l);
                });
                (a.materials.soundtracks || []).forEach(function (t) {
                    var p = document.createElement("p");
                    p.className = "mat-track";
                    p.appendChild(document.createTextNode("\u266A "));
                    var l = document.createElement("a");
                    l.href = t.url; l.target = "_blank"; l.rel = "noopener noreferrer nofollow ugc";
                    l.textContent = t.label;
                    p.appendChild(l); mlist.appendChild(p);
                });
                mbox.hidden = false;
            }
            if (a.editable_hint) {
                document.getElementById("creation-hint").textContent = a.editable_hint;
                document.getElementById("creation-hint-wrap").hidden = false;
            }
            document.getElementById("creation-loading").hidden = true;
            card.hidden = false;
            setupEdit(a, owner);
        }).catch(function () {
            document.getElementById("creation-loading").hidden = true;
            document.getElementById("creation-missing").hidden = false;
        });

        /* Owner-only edit mode: same fields as uploading fresh */
        var CATEGORY_OPTIONS = ["3D Render", "Animals", "Anime", "Architecture", "Cinematic", "Fantasy", "Illustration", "Logo Design", "Nature", "Product", "Realistic", "Sci-Fi"];
        var MODEL_OPTIONS = ["Midjourney", "DALL-E / ChatGPT", "Gemini (Nano Banana)", "Stable Diffusion", "Flux", "Ideogram", "Leonardo AI", "Adobe Firefly", "Recraft", "Runway", "Instinct"].concat(["Veo (Google)", "Sora (OpenAI)", "Kling", "Runway", "Pika", "Hailuo (MiniMax)", "Luma Dream Machine", "Wan", "Seedance", "Hunyuan Video", "PixVerse", "Vidu", "Higgsfield", "Midjourney Video", "Grok Imagine", "Adobe Firefly Video"].filter(function (m) { return m !== "Runway"; }));
        function setupEdit(a, owner) {
            var editBtn = document.getElementById("creation-edit");
            var form = document.getElementById("creation-edit-form");
            if (!editBtn || !form) return;
            fetch("api/me", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (me) {
                if (me && me.user && me.user.is_admin) {
                    var adminDel = document.getElementById("creation-admin-delete");
                    if (adminDel) {
                        adminDel.hidden = false;
                        adminDel.addEventListener("click", function () {
                            if (!window.confirm('Admin: delete "' + (a.title || "this artwork") + '" for good? This removes the image, likes, saves and reports.')) return;
                            adminDel.disabled = true;
                            postJson("api/admin/artworks/" + a.id + "/delete", {}).then(function (res) {
                                if (res.status >= 200 && res.status < 300) { window.location.href = "index.html#explore"; return; }
                                adminDel.disabled = false;
                                alert(res.data.error || "Could not delete.");
                            }).catch(function () {
                                adminDel.disabled = false;
                                alert("Could not reach the server.");
                            });
                        });
                    }
                }
                if (!me || !me.user || me.user.handle.toLowerCase() !== (owner.handle || "").toLowerCase()) return;
                editBtn.hidden = false;
                var projSelect = document.getElementById("creation-project");
                if (projSelect) {
                    fetch("api/my/projects", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
                        var projects = (d && d.projects) || [];
                        if (!projects.length) return;
                        projSelect.textContent = "";
                        var none = document.createElement("option");
                        none.value = "";
                        none.textContent = "No project";
                        projSelect.appendChild(none);
                        projects.forEach(function (p) {
                            var o = document.createElement("option");
                            o.value = p.id;
                            o.textContent = p.title;
                            if ((p.artworks || []).some(function (w) { return w.id === a.id; })) o.selected = true;
                            projSelect.appendChild(o);
                        });
                        projSelect.hidden = false;
                    }).catch(function () { /* keep hidden */ });
                    projSelect.addEventListener("change", function () {
                        projSelect.disabled = true;
                        postJson("api/artworks/" + a.id + "/project", { projectId: projSelect.value }).then(function () {
                            projSelect.disabled = false;
                        }).catch(function () { projSelect.disabled = false; });
                    });
                }
            }).catch(function () { /* visitor */ });

            var combo = document.getElementById("edit-model-combo");
            var modelInput = form.elements.model;
            var listbox = document.getElementById("edit-model-listbox");
            var renderModelList = function () {
                var f = (modelInput.value || "").trim().toLowerCase();
                listbox.textContent = "";
                MODEL_OPTIONS.filter(function (m) { return !f || m.toLowerCase().indexOf(f) > -1; }).forEach(function (m) {
                    var b = document.createElement("button");
                    b.type = "button";
                    b.className = "combo-option";
                    b.textContent = m;
                    b.addEventListener("click", function () { modelInput.value = m; listbox.hidden = true; modelInput.focus(); });
                    listbox.appendChild(b);
                });
                if (!listbox.children.length) {
                    var em = document.createElement("div");
                    em.className = "combo-empty";
                    em.textContent = "No match - your custom model name will be used";
                    listbox.appendChild(em);
                }
            };
            document.getElementById("edit-model-toggle").addEventListener("click", function (e) { e.preventDefault(); if (listbox.hidden) { renderModelList(); listbox.hidden = false; } else { listbox.hidden = true; } });
            modelInput.addEventListener("focus", function () { renderModelList(); listbox.hidden = false; });
            modelInput.addEventListener("input", function () { renderModelList(); listbox.hidden = false; });
            modelInput.addEventListener("keydown", function (e) {
                if (e.key === "Escape") listbox.hidden = true;
                if (e.key === "Enter") { e.preventDefault(); listbox.hidden = true; }
            });
            document.addEventListener("click", function (e) { if (!combo.contains(e.target)) listbox.hidden = true; });

            var chipsWrap = document.getElementById("edit-tags-chips");
            var tagsField = document.getElementById("edit-tags-field");
            var tagChips = [];
            var renderChips = function () {
                Array.prototype.slice.call(chipsWrap.querySelectorAll(".tag-chip")).forEach(function (n) { n.remove(); });
                tagChips.forEach(function (t, i) {
                    var chip = document.createElement("span");
                    chip.className = "tag-chip";
                    chip.appendChild(document.createTextNode(t));
                    var x = document.createElement("button");
                    x.type = "button";
                    x.className = "tag-chip-x";
                    x.setAttribute("aria-label", "Remove tag " + t);
                    x.textContent = "\u00D7";
                    x.addEventListener("click", function () { tagChips.splice(i, 1); renderChips(); });
                    chip.appendChild(x);
                    chipsWrap.insertBefore(chip, tagsField);
                });
            };
            var addTag = function (raw) {
                var t = (raw || "").trim().replace(/,+$/, "").trim();
                if (t && tagChips.indexOf(t) === -1 && tagChips.length < 10) { tagChips.push(t); renderChips(); }
            };
            tagsField.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(tagsField.value); tagsField.value = ""; }
                else if (e.key === "Backspace" && !tagsField.value && tagChips.length) { tagChips.pop(); renderChips(); }
            });
            tagsField.addEventListener("blur", function () { addTag(tagsField.value); tagsField.value = ""; });

            var displayEls = ["creation-title", "creation-model", "creation-tags", "creation-category", "creation-prompt-label", "creation-prompt", "creation-copy", "creation-hint-wrap"];
            var catSelect = form.elements.category;
            CATEGORY_OPTIONS.forEach(function (c) {
                var o = document.createElement("option");
                o.value = c;
                o.textContent = c;
                catSelect.appendChild(o);
            });
            editBtn.addEventListener("click", function () {
                form.elements.title.value = a.title || "";
                modelInput.value = a.model || "";
                catSelect.value = a.category || "";
                form.elements.prompt.value = a.prompt || "";
                form.elements.editableHint.value = a.editable_hint || "";
                var ehw = document.getElementById("edit-howto-wrap");
                if (ehw) { ehw.hidden = a.media_type !== "video"; form.elements.howTo.value = a.howto || ""; }
                tagChips = (a.tags || []).slice(0, 10);
                renderChips();
                displayEls.forEach(function (id) { document.getElementById(id).hidden = true; });
                editBtn.hidden = true;
                form.hidden = false;
                form.elements.title.focus();
            });
            document.getElementById("creation-edit-cancel").addEventListener("click", function () {
                form.hidden = true;
                displayEls.forEach(function (id) {
                    var node = document.getElementById(id);
                    node.hidden = id === "creation-hint-wrap" ? !(a.editable_hint) : (id === "creation-category" ? !a.category : false);
                });
                editBtn.hidden = false;
            });
            document.getElementById("creation-delete").addEventListener("click", function () {
                if (!window.confirm('Delete "' + (a.title || "this artwork") + '" for good? This removes the image and its likes, saves and comments.')) return;
                postJson("api/artworks/" + a.id + "/delete", {}).then(function (res) {
                    if (res.status >= 200 && res.status < 300) { window.location.href = "/" + owner.handle; return; }
                    var status = document.getElementById("creation-edit-status");
                    status.textContent = res.data.error || "Could not delete. Please try again.";
                    status.hidden = false;
                }).catch(function () {
                    var status = document.getElementById("creation-edit-status");
                    status.textContent = "Could not reach the server. Please try again.";
                    status.hidden = false;
                });
            });
            form.addEventListener("submit", function (e) {
                e.preventDefault();
                var status = document.getElementById("creation-edit-status");
                status.hidden = true;
                addTag(tagsField.value);
                tagsField.value = "";
                var saveBtn = form.querySelector("button[type=submit]");
                saveBtn.disabled = true;
                saveBtn.textContent = "Saving...";
                postJson("api/artworks/" + a.id + "/update", {
                    title: (form.elements.title.value || "").trim(),
                    model: (modelInput.value || "").trim(),
                    prompt: form.elements.prompt.value || "",
                    editableHint: form.elements.editableHint.value || "",
                    howTo: a.media_type === "video" ? (form.elements.howTo.value || "") : undefined,
                    category: catSelect.value,
                    tags: tagChips.slice(0, 10),
                }).then(function (res) {
                    saveBtn.disabled = false;
                    saveBtn.textContent = "Save changes";
                    if (res.status >= 200 && res.status < 300 && res.data.artwork) {
                        a = res.data.artwork;
                        showHowto(a);
                        document.title = a.title + " | ArtLibrary";
                        document.getElementById("creation-title").textContent = a.title;
                        document.getElementById("creation-model").textContent = a.model ? "Made with " + a.model : "";
                        var tagsWrap = document.getElementById("creation-tags");
                        tagsWrap.textContent = "";
                        (a.tags || []).forEach(function (t) {
                            var tag = document.createElement("span");
                            tag.className = "creation-tag";
                            tag.textContent = t;
                            tagsWrap.appendChild(tag);
                        });
                        var catChip2 = document.getElementById("creation-category");
                        if (catChip2) { catChip2.textContent = a.category || ""; }
                        document.getElementById("creation-prompt").textContent = a.prompt;
                        document.getElementById("creation-hint").textContent = a.editable_hint || "";
                        form.hidden = true;
                        displayEls.forEach(function (id) {
                            var node = document.getElementById(id);
                            node.hidden = id === "creation-hint-wrap" ? !a.editable_hint : (id === "creation-category" ? !a.category : false);
                        });
                        editBtn.hidden = false;
                        return;
                    }
                    status.textContent = res.data.error || "Could not save. Please try again.";
                    status.hidden = false;
                }).catch(function () {
                    saveBtn.disabled = false;
                    saveBtn.textContent = "Save changes";
                    status.textContent = "Could not reach the server. Check your connection and try again.";
                    status.hidden = false;
                });
            });
        }

        document.getElementById("creation-copy").addEventListener("click", function () {
            var text = document.getElementById("creation-prompt").textContent;
            var done = function () { document.getElementById("creation-copied").hidden = false; };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done, done);
            } else {
                var ta = document.createElement("textarea");
                ta.value = text;
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand("copy"); } catch (e) { /* noop */ }
                ta.remove();
                done();
            }
        });
    })();
})();
