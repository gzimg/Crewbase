--[[
	Crewbase activity tracker
	https://crewbase.dev

	How to install:
	  1. Put this Script in ServerScriptService.
	  2. In Game Settings > Security, turn on "Allow HTTP Requests".
	  3. Publish your game. That's it.

	What it tracks for your staff: time in game, minutes away (AFK) and chat
	messages. Away time is worked out on the server from movement and chat, so
	players can't fake it. The minimum rank to track is set on the Crewbase
	website and picked up here when a server starts.

	Your workspace's key is below. Keep it secret: anyone with it can send
	activity to your workspace. If it leaks, make a new key in Crewbase and
	download this tracker again.

	Crewbase is open source under the GPL-3.0: https://github.com/gzimg/Crewbase
]]

local SETTINGS = {
	url = "<url>", -- Filled in when you download. Don't change.
	key = "<apikey>", -- Filled in when you download. Keep it secret.

	trackStudio = false, -- Count time spent testing in Roblox Studio?
	trackPrivateServers = false, -- Count time in private (VIP) servers?
	minutesUntilAway = 3, -- How long without moving or chatting before someone counts as away
}

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local VERSION = "crewbase-1"
local CHECK_EVERY = 5 -- seconds between away checks

local function info(...)
	print("[Crewbase]", ...)
end
local function problem(...)
	warn("[Crewbase]", ...)
end

if SETTINGS.url == "<" .. "url>" or SETTINGS.key == "<" .. "apikey>" then
	return problem("This tracker isn't set up yet. Download it again from your workspace's activity settings.")
end
if RunService:IsStudio() and not SETTINGS.trackStudio then
	return info("Not tracking activity in Studio.")
end
if game.PrivateServerId ~= "" and game.PrivateServerOwnerId ~= 0 and not SETTINGS.trackPrivateServers then
	return info("Not tracking activity in private servers.")
end

---------------------------------------------------------------- talking to Crewbase

local function request(method, path, body)
	local ok, res = pcall(function()
		return HttpService:RequestAsync({
			Url = SETTINGS.url .. path,
			Method = method,
			Headers = {
				["Content-Type"] = "application/json",
				["authorization"] = SETTINGS.key,
				["x-crewbase-tracker"] = VERSION,
			},
			Body = body and HttpService:JSONEncode(body) or nil,
		})
	end)
	if not ok then
		return false, 0, nil, tostring(res)
	end
	local data
	pcall(function()
		data = HttpService:JSONDecode(res.Body)
	end)
	return res.Success, res.StatusCode, data
end

-- Sends a request, trying again after 2, 4, 8 and 16 seconds if Crewbase or the
-- connection is having trouble. Mistakes on our side (like a wrong key) aren't retried.
local function send(method, path, body, attempts)
	attempts = attempts or 5
	local lastError
	for attempt = 1, attempts do
		local ok, status, data, err = request(method, path, body)
		if ok then
			return true, data
		end
		lastError = err or (data and data.error) or ("HTTP " .. tostring(status))
		if status == 401 then
			problem("Crewbase didn't accept this tracker's key. Download the tracker again from your workspace.")
			return false, data
		end
		if status >= 400 and status < 500 and status ~= 429 then
			return false, data
		end
		if lastError and lastError:find("Http requests are not enabled", 1, true) then
			problem('Turn on "Allow HTTP Requests" in Game Settings > Security.')
			return false
		end
		if attempt < attempts then
			task.wait(2 ^ attempt)
		end
	end
	problem("Couldn't reach Crewbase: " .. tostring(lastError))
	return false
end

---------------------------------------------------------------- settings from the website

local groupId, minRank = 0, 0
do
	local ok, data = send("GET", "/api/activity/config", nil, 3)
	if ok and type(data) == "table" then
		groupId = tonumber(data.groupId) or 0
		minRank = tonumber(data.minRank) or 0
	end
end

---------------------------------------------------------------- tracking players

-- tracked[userId] = { lastActive = os.clock(), awaySeconds = 0, messages = 0, lastPosition = Vector3? }
local tracked = {}

local function meetsRank(player)
	if minRank <= 0 or groupId <= 0 then
		return true
	end
	local ok, rank = pcall(function()
		return player:GetRankInGroup(groupId)
	end)
	if not ok then
		return true -- Roblox didn't answer; Crewbase checks the rank again anyway
	end
	return rank >= minRank
end

local function onJoin(player)
	if tracked[player.UserId] or not meetsRank(player) then
		return
	end
	local entry = { lastActive = os.clock(), awaySeconds = 0, messages = 0 }
	tracked[player.UserId] = entry

	player.Chatted:Connect(function()
		local t = tracked[player.UserId]
		if t then
			t.messages += 1
			t.lastActive = os.clock()
		end
	end)

	task.spawn(function()
		local ok, data =
			send("POST", "/api/activity/session?type=create", { userid = player.UserId, placeid = game.PlaceId })
		if ok and type(data) == "table" and data.tracked == false then
			tracked[player.UserId] = nil -- below the minimum rank on the website
		elseif ok then
			info("Tracking activity for " .. player.Name)
		end
	end)
end

local function finished(userId)
	local t = tracked[userId]
	if not t then
		return nil
	end
	tracked[userId] = nil
	return { userid = userId, idleTime = math.floor(t.awaySeconds / 60), messages = t.messages }
end

local function onLeave(player)
	local summary = finished(player.UserId)
	if summary then
		send("POST", "/api/activity/session?type=end", summary)
	end
end

-- Away detection, on the server: anyone who hasn't moved or chatted for
-- `minutesUntilAway` starts counting away time until they do something again.
task.spawn(function()
	local awayAfter = math.max(1, SETTINGS.minutesUntilAway) * 60
	while true do
		task.wait(CHECK_EVERY)
		local now = os.clock()
		for userId, t in pairs(tracked) do
			local player = Players:GetPlayerByUserId(userId)
			local character = player and player.Character
			local root = character and character:FindFirstChild("HumanoidRootPart")
			local humanoid = character and character:FindFirstChildOfClass("Humanoid")
			if root then
				local moved = t.lastPosition and (root.Position - t.lastPosition).Magnitude > 1
				local walking = humanoid and humanoid.MoveDirection.Magnitude > 0
				if moved or walking then
					t.lastActive = now
				end
				t.lastPosition = root.Position
			end
			if now - t.lastActive >= awayAfter then
				t.awaySeconds += CHECK_EVERY
			end
		end
	end
end)

Players.PlayerAdded:Connect(onJoin)
Players.PlayerRemoving:Connect(onLeave)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(onJoin, player)
end

-- When the server shuts down, end everyone's session in one request
game:BindToClose(function()
	if RunService:IsStudio() and not SETTINGS.trackStudio then
		return
	end
	local sessions = {}
	for userId in pairs(tracked) do
		table.insert(sessions, finished(userId))
	end
	if #sessions > 0 then
		local ok = send("POST", "/api/activity/bulk-end", { sessions = sessions }, 2)
		if ok then
			info(("Saved activity for %d player(s) before shutting down"):format(#sessions))
		end
	end
end)

info("Activity tracker started")
